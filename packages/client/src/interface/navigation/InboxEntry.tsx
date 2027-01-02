import { type JSX, For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Message } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { Avatar, IconButton } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { nameRoom } from "@revolt/ui/components/features/profiles/nameRoom";
import { VoiceName } from "@revolt/ui/components/features/voice/VoiceName";
import {
  Body,
  Line,
  MessagePreview,
  When,
  Where,
  usePlace,
  wearer,
} from "./MentionsPanel";

/**
 * One message in the saved list or the reminders: who wrote it, where, its
 * words and its files, with its own actions at the end of the row. Selecting
 * the message jumps to it. A message that is gone, or closed to the person,
 * is drawn as one quiet line: the server sends nothing of it.
 *
 * [avatar] Name                         note   [action] [action]
 *          Server · #channel
 *          words of the message…
 *          [clip] file.png +2
 */
export function InboxEntry(props: {
  message: Message | undefined;
  /** Short line at the end of the name row (a time) */
  note?: JSX.Element;
  /** Icon buttons at the end of the row */
  actions: JSX.Element;
  onOpen: (message: Message) => void;
  testId?: string;
}) {
  const { t } = useLingui();

  const place = usePlace();

  const files = (message: Message) =>
    (message.attachments ?? []).map((file) => file.filename ?? t`File`);

  return (
    <Row
      data-entry
      data-testid={props.testId}
      data-unavailable={!props.message || undefined}
    >
      <Show
        when={props.message}
        fallback={
          <Gone>
            <Icon name="eye-slash" size={20} />
            <span>
              <Trans>This message is no longer available.</Trans>
            </span>
          </Gone>
        }
      >
        {(message) => (
          <Main type="button" onClick={() => props.onOpen(message())}>
            <AvatarDecoration
              decoration={wearer(message())?.style?.decoration}
              file={wearer(message())?.style?.decoration_file}
              size={36}
            >
              <Avatar
                size={36}
                src={message().animatedAvatarURL}
                fallback={message().username}
              />
            </AvatarDecoration>
            <Body>
              <Line>
                <strong
                  class={nameRoom}
                  data-name-room=""
                  dir="auto"
                  style={{ color: message().roleColour ?? undefined }}
                >
                  <VoiceName
                    name={message().username}
                    user={wearer(message())}
                    member={wearer(message()) ? message().member : undefined}
                  />
                </strong>
                <Show when={props.note}>
                  <When>{props.note}</When>
                </Show>
              </Line>
              <Where>
                <span class="place">
                  <For each={place(message())}>
                    {(part, index) => (
                      <>
                        {index() > 0 ? " · " : ""}
                        <bdi>{part}</bdi>
                      </>
                    )}
                  </For>
                </span>
              </Where>
              <Show when={message().content}>
                <MessagePreview content={message().content} />
              </Show>
              <Show when={files(message()).length}>
                <Files>
                  <Icon name="paperclip" size={16} />
                  <bdi>{files(message())[0]}</bdi>
                  <Show when={files(message()).length > 1}>
                    <span>+{files(message()).length - 1}</span>
                  </Show>
                </Files>
              </Show>
            </Body>
          </Main>
        )}
      </Show>
      <Actions>{props.actions}</Actions>
    </Row>
  );
}

/** An icon button at the end of an entry */
export function EntryAction(props: {
  icon: "x" | "clock" | "pencil-simple" | "check";
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <IconButton
      variant="standard"
      size="sm"
      aria-label={props.label}
      isDisabled={props.disabled}
      data-testid={props.testId}
      onPress={props.onPress}
    >
      <Icon name={props.icon} size={20} />
    </IconButton>
  );
}

/**
 * The row of a mention (MentionsPanel `Item`) with the same padding, radius
 * and states: the whole row lights up and opens the message; only the icon
 * buttons at the end sit above it. Phones: the rows of one list
 * form one filled group with a hairline between them, as the mentions page
 * and the settings lists do.
 */
const Row = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    width: "100%",
    flexShrink: 0,
    padding: "10px 12px",
    border: "none",
    borderRadius: "var(--z-radius-md, 12px)",
    // each message on its own surface, as in the mentions
    background: "var(--z-box-bg)",
    "&:has(> button:hover)": { background: "var(--z-nav-hover)" },
    "&:has(> button:active)": { background: "var(--z-nav-selected)" },
    "&:has(> button:focus-visible)": {
      outline: "2px solid var(--z-focus)",
    },
    _phone: {
      padding: "12px 14px",
      border: "none",
      borderRadius: 0,
      background:
        "var(--z-sheet-group, color-mix(in srgb, var(--z-fg-primary) 5%, transparent))",
      "[data-entry] + &": {
        borderTop: "1px solid var(--z-float-divider, var(--z-border-subtle))",
      },
      "&:not([data-entry] + &)": {
        borderStartStartRadius: "14px",
        borderStartEndRadius: "14px",
      },
      "&:not(:has(+ [data-entry]))": {
        borderEndStartRadius: "14px",
        borderEndEndRadius: "14px",
      },
    },
  },
});

const Main = styled("button", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    flex: 1,
    minWidth: 0,
    padding: 0,
    border: "none",
    background: "none",
    color: "inherit",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    outline: "none",
    // the whole card is the target, not only the words
    "&::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      borderRadius: "inherit",
    },
  },
});

const Gone = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flex: 1,
    minWidth: 0,
    minHeight: "36px",
    fontSize: "14px",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "var(--z-icon-neutral)",
  },
});

const Files = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    minWidth: 0,
    _phone: { marginBlockStart: "4px" },
    fontSize: "13px",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "var(--z-icon-neutral)",
    "& bdi": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& span": { flexShrink: 0 },
  },
});

/** Above the card's own target; pulled into the padding so the card keeps
 * the height of a mention */
const Actions = styled("div", {
  base: {
    position: "relative",
    zIndex: 1,
    display: "flex",
    alignItems: "center",
    flexShrink: 0,
    gap: "4px",
    marginInlineEnd: 0,
    // a small quiet button, 28 px (a finger keeps its larger one)
    "@media (min-width: 601px)": {
      "& > button": {
        width: "28px !important",
        minWidth: "28px !important",
        height: "28px !important",
        borderRadius: "8px !important",
      },
    },
    _phone: { gap: 0, marginBlock: "-10px", marginInlineEnd: "-10px" },
  },
});

/** Title row of a list on phones: the title and the close button */
export const TitleRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
  },
});

/** Small heading over a group of entries */
export const Section = styled("h3", {
  base: {
    margin: 0,
    padding: "6px 12px 4px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
    // as the day titles of the mentions page
    _phone: { fontSize: "13px", padding: "10px 12px 4px" },
  },
});
