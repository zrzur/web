import { type JSX, Show, createSignal, onCleanup } from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { type Team, teamLevelWings } from "@revolt/client/teams";
import { TranslatedError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import { Button } from "@revolt/ui";
import { TeamAvatar } from "@revolt/ui/components/features/profiles/TeamAvatar";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * The small parts every team page shares: the same surfaces, borders,
 * corners and sizes as the Events and Tournaments pages (`--z-box-*`,
 * `--z-fg-*`), no colour of their own.
 */

/**
 * A look the team's level does not unlock yet: a lock, the level it needs
 * and, for a team that exists, the way to give it Wings (the same Wings
 * window as a server's)
 */
export function LevelLock(props: {
  level: number;
  /** The team, when it exists (a new team has no Wings yet) */
  team?: Team;
  onChanged?: () => void;
  testId?: string;
}) {
  const { openModal } = useModals();
  return (
    <Lock data-testid={props.testId ?? "team-level-lock"}>
      <Icon name="lock-simple" size={14} />
      <span>
        <Plural
          value={teamLevelWings(props.level)}
          one="Needs # Wing"
          other="Needs # Wings"
        />
      </span>
      <Show when={props.team}>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          data-testid="team-lock-give-wings"
          onClick={() =>
            openModal({
              type: "supercharge_team",
              team: props.team!,
              onChanged: props.onChanged,
            })
          }
        >
          <Trans>Give Wings</Trans>
        </button>
      </Show>
    </Lock>
  );
}

const Lock = styled("span", {
  base: {
    display: "inline-flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "4px",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-fg-secondary)",
    "& button": {
      padding: 0,
      border: "none",
      background: "none",
      font: "inherit",
      fontWeight: 600,
      color: "var(--z-link, var(--z-accent))",
      cursor: "pointer",
      _hover: { textDecoration: "underline" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "1px",
        borderRadius: "2px",
      },
    },
  },
});

/** A button that asks once more before it acts */
export function ConfirmButton(props: {
  children: JSX.Element;
  confirm?: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  danger?: boolean;
  testId?: string;
}) {
  const { t } = useLingui();
  const [armed, setArmed] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));
  return (
    <Button
      size="sm"
      variant={armed() || props.danger ? "_error" : "tonal"}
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

/** What went wrong, in the reader's language */
export function TeamProblem(props: { error: unknown }) {
  return (
    <Problem role="alert" data-testid="team-error">
      <span>
        <TranslatedError error={props.error} />
      </span>
    </Problem>
  );
}

/** A team's logo, or its monogram on the team colour */
export function TeamLogo(props: {
  url?: string;
  name: string;
  size: number;
  /** The team as the screen has it: its colour and level decide the look */
  team?: Partial<Team>;
  colourAllowed?: boolean;
}) {
  return (
    <TeamAvatar
      team={{ ...(props.team ?? {}), name: props.name }}
      url={props.url}
      size={props.size}
      colourAllowed={props.colourAllowed}
    />
  );
}

/** Nothing to show yet, and how to change that */
export function Empty(props: { children: JSX.Element; testId?: string }) {
  return (
    <EmptyLine data-testid={props.testId}>
      <Icon name="users-three" size={20} />
      <span>{props.children}</span>
    </EmptyLine>
  );
}

/** A loading line, the same in every list */
export function Loading() {
  return (
    <EmptyLine role="status">
      <span>
        <Trans>Loading…</Trans>
      </span>
    </EmptyLine>
  );
}

const EmptyLine = styled("p", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    margin: 0,
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-fg-muted)",
  },
});

/**
 * A fact or state beside the team: outlined, never filled (a filled shape is
 * a button), as the tournaments' chips (docs/design/tournaments-layout.md §6)
 */
export const Chip = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    flex: "none",
    minHeight: "22px",
    paddingInline: "8px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: "16px",
    whiteSpace: "nowrap",
    background: "transparent",
    border: "1px solid var(--z-border-strong)",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-fg-muted)",
    "&[data-tone=open]": {
      color: "var(--z-fg-primary)",
      "--z-icon-color": "var(--z-accent)",
    },
    // a team's level: the accent, not the premium gold
    "&[data-tone=wings]": {
      color: "var(--z-fg-primary)",
      borderColor: "color-mix(in srgb, var(--z-accent) 55%, transparent)",
      "--z-icon-color": "var(--z-accent)",
    },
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
  },
});

export const Title = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flex: "1 1 auto",
    minWidth: 0,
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
  },
});

export const BackLink = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    flex: "none",
    alignSelf: "flex-start",
    color: "var(--z-fg-secondary)",
    fontSize: "15px",
    textDecoration: "none",
    borderRadius: "var(--z-radius-sm, 6px)",
    "--z-icon-color": "currentColor",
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
    gap: "12px",
    minWidth: 0,
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    "& > h2, & > header h2": {
      margin: 0,
      fontSize: "15px",
      fontWeight: 650,
      color: "var(--z-fg-primary)",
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
    "--z-icon-color": "var(--z-fg-secondary)",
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

/** Facts in columns: what, then its value */
export const Facts = styled("dl", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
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
      fontVariantNumeric: "tabular-nums",
    },
  },
});

/** Filter tabs inside a page (the same look as the list tabs) */
export const Tabs = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    minWidth: 0,
    // a flex item of the scrolling Body: with its own overflow its least
    // height is 0, so a long page squeezed it to nothing; keep its height
    flexShrink: 0,
    overflowX: "auto",
    scrollbarWidth: "none",
    "&::-webkit-scrollbar": { display: "none" },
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
      "&[aria-selected=true]": {
        background: "var(--z-nav-active)",
        color: "var(--z-fg-primary)",
      },
      _phone: { minHeight: "40px" },
    },
  },
});

/** A label over a field */
export const Field = styled("label", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    minWidth: 0,
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    "& small": {
      fontSize: "12px",
      fontWeight: 400,
      color: "var(--z-fg-muted)",
    },
  },
});

/** Two-column form rows that fall to one column on phones */
export const FormGrid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "16px",
    _phone: { gridTemplateColumns: "minmax(0, 1fr)" },
    "& > [data-span]": { gridColumn: "1 / -1" },
  },
});

/** A person in a list: picture, name, what they are, and what can be done */
export const PersonRow = styled("li", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minWidth: 0,
    minHeight: "48px",
    paddingBlock: "4px",
    "& > [data-who]": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      flex: 1,
      minWidth: 0,
    },
    "& [data-name]": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      minWidth: 0,
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      // the row keeps the page's direction, so the name stays beside the
      // picture; the name itself is isolated (<bdi>) in its own direction
      textAlign: "start",
      "& > bdi": {
        minWidth: 0,
        overflow: "hidden",
        textOverflow: "ellipsis",
      },
    },
    "& [data-sub]": {
      fontSize: "12px",
      color: "var(--z-fg-secondary)",
      overflowWrap: "anywhere",
    },
  },
});

export const PeopleList = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
});
