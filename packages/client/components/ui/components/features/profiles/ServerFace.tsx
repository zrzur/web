import { type JSX, For, Show, createSignal } from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";
import { decodeTime } from "ulid";

import { TranslatedError } from "@revolt/i18n/errors";
import { Avatar } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

import { ServerTag } from "./ServerTag";

/** What a server's card shows, wherever it opens */
export interface ServerLook {
  id: string;
  name: string;
  icon?: string;
  banner?: string;
  tag?: Parameters<typeof ServerTag>[0]["look"] | null;
  online?: number;
  members?: number;
  description?: string | null;
  link?: string | null;
  tags?: string[];
}

/** More than the first lines: a long description */
const long = (text?: string | null) =>
  !!text && (text.trim().length > 110 || text.trim().split("\n").length > 3);

/**
 * A server on a card, laid out as Discord's: the banner, a large icon over
 * its edge, the name with its tag, who is online and how many members, since
 * when it exists, its description, link and Discover keywords, then the way
 * in (`children`). One face for the card of a server's tag and for an
 * invitation in a message. `details`: a switch opens the whole description
 * and the keywords.
 */
export function ServerFace(props: {
  look: ServerLook;
  details?: boolean;
  error?: unknown;
  children: JSX.Element;
}) {
  const { i18n } = useLingui();
  const [whole, setWhole] = createSignal(false);
  const more = () =>
    !!props.details &&
    (long(props.look.description) || !!props.look.tags?.length);
  // a server's id carries the time it was made
  const since = () => {
    try {
      return new Intl.DateTimeFormat(i18n().locale, {
        month: "short",
        year: "numeric",
      }).format(new Date(decodeTime(props.look.id)));
    } catch {
      return "";
    }
  };

  return (
    <>
      <Top
        style={{
          "background-image": props.look.banner
            ? `url("${props.look.banner}")`
            : undefined,
          "--card-tone": props.look.tag?.colour || undefined,
        }}
      />
      <Logo>
        <Avatar
          size={72}
          shape="rounded-square"
          src={props.look.icon}
          fallback={props.look.name}
        />
      </Logo>
      <Body>
        <Name>
          <bdi dir="auto">{props.look.name}</bdi>
          <Show when={props.look.tag}>
            {(tag) => <ServerTag look={tag()} inert />}
          </Show>
        </Name>
        <Meta>
          <Show when={props.look.online !== undefined}>
            <span data-testid="server-card-online">
              <Dot data-online />
              <Plural
                value={props.look.online!}
                one="# online"
                other="# online"
              />
            </span>
          </Show>
          <Show when={props.look.members !== undefined}>
            <span data-testid="server-card-members">
              <Dot />
              <Plural
                value={props.look.members!}
                one="# member"
                other="# members"
              />
            </span>
          </Show>
        </Meta>
        <Show when={since()}>
          <Since data-testid="server-card-since">
            <Trans>Since {since()}</Trans>
          </Since>
        </Show>
        <Show when={props.look.description}>
          <Description
            data-shut={whole() ? undefined : ""}
            data-long={
              !whole() && long(props.look.description) ? "" : undefined
            }
          >
            {props.look.description}
          </Description>
        </Show>
        <Show
          when={
            (props.look.link || props.look.tags?.length) && (!more() || whole())
          }
        >
          <Chips data-testid="server-card-chips">
            <Show when={props.look.link}>
              <span dir="ltr">
                <Icon name="link" size={12} />
                zrzur.cc/{props.look.link}
              </span>
            </Show>
            <For each={props.look.tags ?? []}>
              {(tag) => <span dir="auto">{tag}</span>}
            </For>
          </Chips>
        </Show>
        <Show when={more()}>
          <More
            type="button"
            aria-expanded={whole()}
            data-testid="server-card-more"
            onClick={() => setWhole(!whole())}
          >
            <Show when={whole()} fallback={<Trans>Show details</Trans>}>
              <Trans>Hide details</Trans>
            </Show>
          </More>
        </Show>
        <Show when={props.error}>
          <Problem role="alert">
            <TranslatedError error={props.error} />
          </Problem>
        </Show>
        <Action>{props.children}</Action>
      </Body>
    </>
  );
}

/** The banner, or a calm band in the tag's colour */
const Top = styled("div", {
  base: {
    position: "relative",
    height: "112px",
    flexShrink: 0,
    // no banner: a gradient in the tag's colour, as the settings preview
    backgroundImage:
      "linear-gradient(135deg, color-mix(in srgb, var(--card-tone, var(--z-accent)) 55%, var(--server-card-bg, var(--z-popover-bg))), color-mix(in srgb, var(--card-tone, var(--z-accent)) 18%, var(--server-card-bg, var(--z-popover-bg))))",
    backgroundSize: "cover",
    backgroundPosition: "center",
  },
});

const Logo = styled("div", {
  base: {
    position: "absolute",
    top: "68px",
    insetInlineStart: "14px",
    padding: "5px",
    borderRadius: "20px",
    background: "var(--server-card-bg, var(--z-popover-bg))",
    lineHeight: 0,
  },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "6px",
    padding: "44px 16px 16px",
  },
});

const Name = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    "--team-tag-space": "0px",
    minWidth: 0,
    maxWidth: "100%",
    fontSize: "18px",
    fontWeight: 700,
    lineHeight: "24px",
    "& bdi": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const Description = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    marginBlockStart: "4px",
    overflowWrap: "anywhere",
    position: "relative",
    alignSelf: "stretch",
    "&[data-shut]": { maxHeight: "54px", overflow: "hidden" },
    // its foot fades: there is more to read
    "&[data-long]::after": {
      content: '""',
      position: "absolute",
      insetInline: 0,
      bottom: 0,
      height: "30px",
      background:
        "linear-gradient(transparent, var(--server-card-bg, var(--z-popover-bg)))",
    },
  },
});

const Meta = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "4px 14px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
    "& span": { display: "inline-flex", alignItems: "center", gap: "6px" },
  },
});

/** Online (green) or members (grey), as Discord marks them */
const Dot = styled("i", {
  base: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    background: "var(--z-fg-muted)",
    "&[data-online]": { background: "var(--z-status-success)" },
  },
});

const Since = styled("span", {
  base: { fontSize: "13px", color: "var(--z-fg-muted)" },
});

/** The link and Discover keywords, as pills */
const Chips = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    marginBlockStart: "6px",
    "& span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      maxWidth: "100%",
      padding: "3px 10px",
      borderRadius: "999px",
      border: "1px solid var(--z-border-soft)",
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-secondary)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      "--z-icon-color": "var(--z-fg-muted)",
    },
  },
});

/** Opens the whole description and the keywords */
const More = styled("button", {
  base: {
    marginBlockStart: "2px",
    padding: 0,
    border: "none",
    background: "none",
    fontSize: "13px",
    lineHeight: "20px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    cursor: "pointer",
    _hover: { textDecoration: "underline" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
      borderRadius: "4px",
    },
    _phone: { minHeight: "44px" },
  },
});

/** The way in, across the card */
const Action = styled("div", {
  base: {
    alignSelf: "stretch",
    marginBlockStart: "10px",
    display: "grid",
    "& > *": { width: "100%", justifyContent: "center" },
  },
});

const Problem = styled("p", {
  base: { margin: 0, fontSize: "13px", color: "var(--z-danger)" },
});
