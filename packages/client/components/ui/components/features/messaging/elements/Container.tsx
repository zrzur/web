import { JSX, Match, Show, Switch, createSignal, onMount } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useMessage } from "@revolt/app";
import {
  messageAbilities,
  messageAriaKeys,
  noteRowFocus,
  rovingRow,
} from "@revolt/app/interface/channels/text/messageKeys";
import { useDevice } from "@revolt/common";
import { deviceMac } from "@revolt/keybinds/active";
import { Ripple, typography } from "@revolt/ui/components/design";
import { Column, Row } from "@revolt/ui/components/layout";
import {
  NonBreakingText,
  OverflowingText,
  Symbol,
  Time,
} from "@revolt/ui/components/utils";

import { nameRoom } from "../../profiles/nameRoom";
import { MessageToolbar } from "./MessageToolbar";

interface CommonProps {
  /**
   * Whether this is the tail of another message
   */
  tail?: boolean;

  /**
   * Whether to move the username and related to the left
   *
   * If you want to hide it completely, add a <Match when={true} /> to infoMatch
   */
  compact?: boolean;

  /**
   * Whether this message should be treated as a link
   */
  isLink?: boolean | "hide";

  /**
   * The message started a thread: a line runs from the avatar down to the
   * thread's card under the message
   */
  threadSpine?: boolean;
}

type Props = CommonProps & {
  /**
   * Avatar URL
   */
  avatar: JSX.Element;

  /**
   * Pronouns
   */
  pronouns?: string;

  /**
   * Username element
   */
  username: JSX.Element;

  /**
   * Message content
   */
  children: JSX.Element;

  /**
   * Message header
   */
  header?: JSX.Element;

  /**
   * Message info line
   */
  info?: JSX.Element;

  /**
   * Timestamp message was sent at
   */
  timestamp: Date | JSX.Element;

  /**
   * Date message was edited at
   */
  edited?: Date;

  /**
   * Whether this message mentions the user
   */
  mentioned?: boolean;

  /**
   * Whether this message should be highlighted
   */
  highlight?: boolean;

  /**
   * Whether this message is being edited
   */
  editing?: boolean;

  /**
   * Send status of this message
   */
  sendStatus?: "sending" | "failed";

  /**
   * Whether we are hovering this message
   */
  onHover?: (hovering: boolean) => void;

  /**
   * Component to render message context menu
   */
  contextMenu?: () => JSX.Element;

  ref?: HTMLDivElement;

  /**
   * Additional match cases for the inline-start information element
   */
  infoMatch?: JSX.Element;

  /**
   * Reference time to render timestamps from
   */
  _referenceTime?: number;
};

/**
 * Message container layout
 */
const base = cva({
  base: {
    position: "relative",

    display: "flex",
    flexDirection: "column",

    padding: "2px 0",
    background: "transparent",
    minHeight: "1em",
    // quiet start-edge bar for mentions (identity without noise)
    borderInlineStart: "2px solid transparent",

    transition: "background-color 120ms ease, border-color 120ms ease",
    _motionReduce: { transition: "none" },

    // a message reached with Up and Down in the list
    outline: "none",
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
      borderRadius: "var(--z-radius-sm)",
    },

    "& a:hover": {
      textDecoration: "underline",
    },

    // real hover only: on a tablet a tap left :hover stuck, and the
    // toolbar sat over the message above
    "@media (hover: hover)": {
      "&:hover .Toolbar": {
        visibility: "visible",
        opacity: 1,
        transform: "none",
        pointerEvents: "auto",
        transitionDelay: "0s",
        // an animation, not only the transition: the toolbar is first drawn
        // when the pointer arrives, already hovered, and a transition does
        // not run on an element's first style
        animation: "zRiseIn 110ms cubic-bezier(0.2, 0, 0, 1)",
        _motionReduce: { animation: "none" },
      },
    },
    "&:has(.z-media-player--audio .z-media-volume:hover) > .Toolbar, &:has(.z-media-player--audio .z-media-volume :focus-visible) > .Toolbar":
      {
        visibility: "hidden",
        pointerEvents: "none",
      },
  },
  variants: {
    // grouping: a first message opens with air, the rest of the group sits
    // close so one person's run reads as one thought
    tail: {
      true: {
        marginTop: 0,
        paddingBlock: "1px",
      },
      false: {
        marginTop: "calc(var(--message-group-spacing) + 4px)",
      },
    },
    mentioned: {
      true: {
        background:
          "var(--z-mention-bg, var(--md-sys-color-primary-container))",
        borderInlineStartColor: "var(--z-mention-bar, var(--z-highlight))",
      },
    },
    // a message you jumped to: an accent wash with a bar on its start edge
    // (the right in Arabic), settling away; still screens keep a short tint
    highlight: {
      true: {
        animation: "zJumpFlash 1.6s cubic-bezier(0.2, 0, 0, 1)",
        "[dir=rtl] &": { "--flash-edge": "-3px" },
      },
    },
    sendStatus: {
      failed: {
        color: "var(--z-danger, var(--md-sys-color-error))",
      },
      sending: {
        color: "var(--z-fg-muted, var(--md-sys-color-outline))",
      },
      sent: {
        color: "var(--z-fg-primary, var(--md-sys-color-on-surface))",
      },
    },
    isLink: {
      true: {
        cursor: "pointer",
        userSelect: "none",
        position: "relative",

        "& *": {
          pointerEvents: "none",
        },
      },
      false: {
        // a light step of the theme's own hover colour
        // only where hovering exists: on a touch screen :hover would stay on
        // the last message tapped
        "@media (hover: hover)": {
          "&:hover": {
            background: "var(--z-message-hover, var(--z-nav-hover))",
          },
        },
      },
      hide: {},
    },
    iOSTouch: {
      true: {
        "-webkit-touch-callout": "none",
        "-webkit-user-select": "none",
        "user-select": "none",
      },
    },
  },
  defaultVariants: {
    tail: false,
    isLink: false,
    sendStatus: "sent",
  },
});

/**
 * Left-side information or avatar
 */
const Info = styled("div", {
  base: {
    display: "flex",
    flexShrink: 0,
    justifyContent: "center",
    padding: "2px 0 0",
  },
  variants: {
    tail: {
      true: {
        padding: 0,
      },
    },
    spine: {
      true: {
        position: "relative",
        // from under the avatar down to the middle of the thread's card,
        // then across to it (the card is 52 px high and ends the
        // message). Phones keep the card alone: the column is too narrow.
        "&::after": {
          content: '""',
          position: "absolute",
          insetInlineStart: "29px",
          // across the gap to the text column, where the card starts
          insetInlineEnd: "calc(-1 * var(--gap-md))",
          top: "48px",
          // half the card (52 px high, ThreadChip)
          bottom: "26px",
          borderInlineStart: "2px solid var(--z-border-subtle)",
          borderBlockEnd: "2px solid var(--z-border-subtle)",
          borderEndStartRadius: "10px",
          pointerEvents: "none",
        },
        _phone: { "&::after": { display: "none" } },
      },
    },
    compact: {
      true: {},
      false: {
        // 12 + 36 avatar + 12: the text column starts on the same line at any
        // width, 62 px in with the mention bar
        width: "60px",
        // phones: the avatar against the start edge and 12 px to the text,
        // so the words get the width (owner, 2026-11-20)
        _phone: { width: "48px", justifyContent: "flex-start" },
      },
    },
  },
  defaultVariants: {
    compact: false,
  },
});

/**
 * Right-side message content
 */
const Body = styled("div", {
  base: {
    flexGrow: 1,
    display: "flex",
    flexDirection: "column",

    minWidth: 0,
    overflow: "hidden",
    // the author's name is the first line: room above it and at its start
    // for a styled name's glow, pulled back so nothing moves (see nameRoom)
    paddingBlockStart: "8px",
    marginBlockStart: "-8px",
    paddingInlineStart: "8px",
    marginInlineStart: "-8px",
    paddingInlineEnd: "16px",
    // phones: the list already keeps 12 px from the far edge
    _phone: { paddingInlineEnd: "4px" },
  },
  variants: {
    editing: {
      true: {
        flexGrow: 1,
        overflow: "visible",
      },
    },
  },
});

const Content = styled("div", {
  base: {
    minWidth: 0,
    display: "flex",
    gap: "4px",
    flexDirection: "column",

    ...typography.raw({ class: "_messages" }),
    // Arabic gets two more pixels of leading (design direction §4)
    lineHeight: "1.5",
    _rtl: { lineHeight: "1.625" },

    // each paragraph, list and heading follows its own language, whatever
    // the app's language (owner, 2026-11-20): English starts at the left,
    // Arabic at the right. "start" is resolved from the element's own
    // direction (dir="auto"), so a list's numbers sit on its text's side
    "& [dir='auto']": { textAlign: "start" },
    "& p[dir='auto'], & li[dir='auto'], & blockquote[dir='auto'], & h1[dir='auto'], & h2[dir='auto'], & h3[dir='auto']":
      { unicodeBidi: "plaintext" },
  },
});

/**
 * Information text
 */
const infoText = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "var(--gap-sm)",

    color: "var(--md-sys-color-outline)",

    ...typography.raw({ class: "body", size: "small" }),
  },
  variants: {
    prefix: {
      true: {
        width: "60px",
        _phone: { width: "48px" },
        fontSize: "11px",
        lineHeight: "1.5rem",

        overflow: "hidden",
        whiteSpace: "nowrap",

        display: "block",
        textAlign: "center",
      },
    },
    hidden: {
      true: {
        opacity: 0,
        transition: "var(--transitions-fast) opacity",

        _groupHover: {
          opacity: 1,
        },
      },
    },
    shrink: {
      true: {
        flexGrow: 1,
        flexBasis: 0,
        maxWidth: "fit-content",
      },
    },
  },
});

/**
 * Additional styles for compact mode
 */
const CompactInfo = styled(Row, {
  base: {
    flexShrink: 0,
    marginTop: "-2px",
    height: "fit-content",
    paddingInline: "var(--gap-lg) 0",
  },
});

/**
 * The row's content (header and message), which the browser may skip while
 * it is out of view: a channel keeps 150 rows or more, and scrolling back or
 * opening a channel spent most of its time styling, laying out and painting
 * rows nobody could see. A skipped row keeps the height it last had; one never
 * drawn counts as 64 px. The message list keeps rows exact where an estimate
 * could move what the reader sees (HistoryScroller: `data-exact-rows` while a
 * jump lands, `data-fresh` on rows added below the reader until drawn once).
 * Only where the list allows it (`data-skip-rows`, Chromium engines): WebKit
 * moved the text by up to 256 px when skipped rows above the reader were
 * drawn (e2e speed-rows-2026-11-21, webkit).
 *
 * The hover toolbar stays outside this box. Its paint containment clips at
 * the padding edge, so the box reaches 12 px past the row on every side
 * (avatar frames are 1.5x the avatar) with the same negative margin: the
 * layout does not change, and that extra room lets the pointer through to
 * the neighbouring rows.
 */
const body = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    "[data-skip-rows] &": {
      contentVisibility: "auto",
      containIntrinsicBlockSize: "auto 64px",
    },
    padding: "12px",
    margin: "-12px",
    pointerEvents: "none",
    "& > *": { pointerEvents: "auto" },
    "[data-skip-rows][data-exact-rows] &": { contentVisibility: "visible" },
    "[data-skip-rows] [data-fresh] > &": { contentVisibility: "visible" },
  },
});

/**
 * Component to show avatar, username, timestamp and content
 */
export function MessageContainer(props: Props) {
  const { t } = useLingui();
  const { message } = useMessage();
  const { isMobile, isIOSTouch } = useDevice();

  // the toolbar shows on hover only, and drawing one for every row was a fifth
  // of the time of a channel switch: it is made the first time it is needed
  const [wanted, setWanted] = createSignal(false);

  // a row of the conversation, not a copy shown elsewhere (the message in
  // the delete dialog): only these take the focus and the keys
  let row: HTMLDivElement | undefined;
  const [inList, setInList] = createSignal(false);
  onMount(() => setInList(!!row?.closest("[data-message-scroller]")));
  const listed = () => (inList() ? message : undefined);

  /** What a screen reader says for the message: who and when */
  const rowLabel = () => {
    const name =
      message?.masquerade?.name ??
      message?.member?.nickname ??
      message?.author?.displayName ??
      message?.username ??
      "";
    const time = message?.createdAt
      ? new Intl.DateTimeFormat(document.documentElement.lang || undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(message.createdAt)
      : "";
    return t`Message from ${name}, ${time}`;
  };

  return (
    <div
      id={message?.id}
      // keys on a message (R reply, E edit, …): Up and Down in the list
      // move the focus here (messageKeys.ts, listed in Ctrl+/)
      data-message-row={listed()?.id}
      // one message in the tab order: the one the keyboard was on last
      tabIndex={listed() ? (rovingRow() === listed()!.id ? 0 : -1) : undefined}
      onFocus={(event) => {
        const own = listed();
        if (own && event.target === event.currentTarget) noteRowFocus(own.id);
      }}
      role={listed() ? "article" : undefined}
      aria-label={listed() ? rowLabel() : undefined}
      aria-keyshortcuts={
        listed()
          ? messageAriaKeys(deviceMac(), messageAbilities(listed()!)) ||
            undefined
          : undefined
      }
      ref={(element: HTMLDivElement) => {
        row = element;
        // the parent's `ref={…}` arrives as a function
        const parentRef = props.ref as unknown;
        if (typeof parentRef === "function") parentRef(element);
      }}
      onMouseEnter={() => {
        setWanted(true);
        props.onHover?.(true);
      }}
      onMouseLeave={() => props.onHover && props.onHover(false)}
      class={
        "group " +
        base({
          tail: props.tail,
          mentioned: props.mentioned,
          highlight: props.highlight,
          sendStatus: props.sendStatus,
          isLink: props.isLink,
          iOSTouch: isIOSTouch,
        })
      }
      use:floating={{ contextMenu: props.contextMenu }}
    >
      <Show
        when={
          wanted() &&
          !isMobile &&
          message &&
          !message.author?.official &&
          props.isLink !== true &&
          props.isLink !== "hide"
        }
      >
        <MessageToolbar />
      </Show>

      <Show when={props.isLink}>
        <Ripple />
      </Show>

      <div class={body()}>
        {props.header}
        <Row>
          <Info
            tail={props.tail}
            compact={props.compact}
            spine={!!props.threadSpine && !props.tail && !props.compact}
          >
            <Switch fallback={props.avatar}>
              {props.infoMatch ?? <Match when={false} children={null} />}
              <Match when={props.compact}>
                <CompactInfo gap="sm" align>
                  <div
                    class={infoText()}
                    use:floating={{
                      tooltip: {
                        placement: "top",
                        content: () => (
                          <Column>
                            <span>
                              {t`Sent`}{" "}
                              <Time
                                format="datetime"
                                value={props.timestamp}
                                referenceTime={props._referenceTime}
                              />
                            </span>
                            <Show when={props.edited}>
                              <span>
                                {t`Edited`}{" "}
                                <Time
                                  format="datetime"
                                  value={props.edited}
                                  referenceTime={props._referenceTime}
                                />
                              </span>
                            </Show>
                          </Column>
                        ),
                        aria: "",
                      },
                    }}
                  >
                    <Time
                      format="time"
                      value={props.timestamp}
                      referenceTime={props._referenceTime}
                    />
                  </div>
                  {props.username}
                  {props.info}
                  <Show when={props.edited}>
                    <Symbol size={16}>edit</Symbol>
                  </Show>
                </CompactInfo>
              </Match>
              <Match when={props.tail}>
                <div
                  class={infoText({ hidden: !props.edited, prefix: true })}
                  use:floating={{
                    tooltip: {
                      placement: "top",
                      content: () => (
                        <Column>
                          <span>
                            {t`Sent`}{" "}
                            <Time
                              format="datetime"
                              value={props.timestamp}
                              referenceTime={props._referenceTime}
                            />
                          </span>
                          <Show when={props.edited}>
                            <span>
                              {t`Edited`}{" "}
                              <Time
                                format="datetime"
                                value={props.edited}
                                referenceTime={props._referenceTime}
                              />
                            </span>
                          </Show>
                        </Column>
                      ),
                      aria: "",
                    },
                  }}
                >
                  <Show
                    when={props.edited}
                    fallback={
                      <Time
                        value={props.timestamp}
                        format="time"
                        referenceTime={props._referenceTime}
                      />
                    }
                  >
                    {t`(edited)`}
                  </Show>
                </div>
              </Match>
            </Switch>
          </Info>
          <Body editing={props.editing}>
            <Show when={!props.tail && !props.compact}>
              <Row gap="sm" align class={css({ minHeight: "20px" })}>
                {/* room for a styled name's glow inside the cut */}
                <OverflowingText class={nameRoom} data-name-room="">
                  {props.username}
                </OverflowingText>
                <NonBreakingText class={infoText()}>
                  {props.info}
                </NonBreakingText>
                <Show when={props.pronouns}>
                  <OverflowingText class={infoText({ shrink: true })}>
                    <span>{props.pronouns}</span>
                    <span>·</span>
                  </OverflowingText>
                </Show>
                <NonBreakingText class={infoText()}>
                  <Show
                    when={props.timestamp instanceof Date}
                    fallback={props.timestamp as JSX.Element}
                  >
                    <span
                      use:floating={{
                        tooltip: {
                          placement: "top",
                          content: () => (
                            <>
                              {t`Sent`}{" "}
                              <Time
                                format="datetime"
                                value={props.timestamp}
                                referenceTime={props._referenceTime}
                              />
                            </>
                          ),
                          aria: "",
                        },
                      }}
                    >
                      <Time
                        format="calendar"
                        value={props.timestamp}
                        referenceTime={props._referenceTime}
                      />
                    </span>
                  </Show>
                  <Show when={props.edited}>
                    <span
                      use:floating={{
                        tooltip: {
                          placement: "top",
                          content: () => (
                            <>
                              {t`Edited`}{" "}
                              <Time
                                format="datetime"
                                value={props.edited}
                                referenceTime={props._referenceTime}
                              />
                            </>
                          ),
                          aria: "",
                        },
                      }}
                    >
                      {t`(edited)`}
                    </span>
                  </Show>
                </NonBreakingText>
              </Row>
            </Show>
            <Content>{props.children}</Content>
          </Body>
        </Row>
      </div>
    </div>
  );
}
