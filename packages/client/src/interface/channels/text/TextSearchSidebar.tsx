import { For, Show, Suspense, createMemo } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { API, Channel, Message as MessageClass } from "@zrzur/sdk/solid";

import { Message } from "@revolt/app";
import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { errorDetails } from "@revolt/i18n/errors";
import { CircularProgress, Segmented } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";
import { styled } from "styled-system/jsx";

import { searchChannels, searchPeople } from "./SearchBox";
import {
  removeFilter,
  searchScope,
  searchSort,
  setSearchScope,
  setSearchSort,
} from "./searchChoices";
import { useSearchLabels } from "./searchLabels";
import {
  type HasValue,
  type SearchResolver,
  parseSearch,
  toSearchRequest,
} from "./searchSyntax";

type Scope = "channel" | "server";

/**
 * Message search sidebar: words and filters typed in the search box
 * (`from:`, `mentions:`, `has:`, `before:`, `after:`, `during:`, `in:`,
 * `pinned:`), in this channel or the whole server, results grouped by
 * channel. Also lists the pinned messages (`query.pinned`).
 */
export function TextSearchSidebar(props: {
  channel: Channel;
  query: Omit<API.DataMessageSearch, "include_users">;
  /** Phones: a chip was tapped away; the search field takes the new text */
  onQuery?: (query: string) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useSearchLabels();
  // shared with the phone's filter sheet, which is opened from the search
  // field's row, far from this page (searchChoices.ts)
  const sort = searchSort as () => API.DataMessageSearch["sort"];
  const setSort = setSearchSort as (
    value: API.DataMessageSearch["sort"],
  ) => void;
  const scope = searchScope;
  const setScope = setSearchScope;
  const device = useDevice();
  // phones: the place, the order and the filters are picked in the sheet;
  // this page keeps the chips and the results
  const phone = () => device.layout() === "phone" && !pinsList();

  // the pins list sends its own query; typed text goes through the syntax
  const pinsList = () =>
    !!props.query.pinned && props.query.query === undefined;
  const parsed = createMemo(() => parseSearch(props.query.query ?? ""));

  const resolver: SearchResolver = {
    user(name) {
      const wanted = name.toLowerCase();
      const people = searchPeople(props.channel, client());
      return (
        people.find((p) => p.username?.toLowerCase() === wanted) ??
        people.find((p) => p.name.toLowerCase() === wanted)
      )?.id;
    },
    channel(name) {
      const wanted = name.toLowerCase();
      return searchChannels(props.channel).find(
        (c) => c.name.toLowerCase() === wanted,
      )?.id;
    },
    get inServer() {
      return !!props.channel.server;
    },
  };

  const request = createMemo(() => toSearchRequest(parsed(), resolver));

  // names this device has not loaded yet: ask the server before saying
  // there is nobody of that name (the answer fills the member cache)
  const unknownNames = createMemo(() =>
    request()
      .problems.filter((p) => p.reason === "unknown-user")
      .map((p) => p.value),
  );
  const lookup = useQuery(() => ({
    enabled: !!props.channel.server && unknownNames().length > 0,
    queryKey: ["search-members", props.channel.serverId, unknownNames()],
    queryFn: async () => {
      for (const name of unknownNames())
        await props.channel
          .server!.queryMembersExperimental(name)
          .catch(() => undefined);
      return true;
    },
    staleTime: 60_000,
  }));
  const lookingUp = () => lookup.isFetching;

  /** Problems to show: unknown names only once the server was asked */
  const problems = () =>
    request().problems.filter(
      (p) => !(p.reason === "unknown-user" && lookingUp()),
    );

  const effectiveScope = (): Scope =>
    props.channel.server && (request().serverWide || scope() === "server")
      ? "server"
      : "channel";

  const ready = () =>
    pinsList() ||
    (!request().empty && request().problems.length === 0 && !lookingUp());

  const rateLimited = () =>
    (query.error as { status?: number } | null)?.status === 429;

  const query = useQuery(() => ({
    enabled: ready(),
    queryKey: [
      "search",
      props.channel.id,
      effectiveScope(),
      pinsList() ? props.query : request().params,
      sort(),
    ],
    queryFn: async () => {
      if (pinsList()) {
        return (await props.channel.searchWithUsers(props.query)).messages;
      }
      const params = { ...request().params, sort: sort() };
      if (effectiveScope() === "server") {
        return (await props.channel.server!.searchMessagesWithUsers(params))
          .messages;
      }
      return (await props.channel.searchWithUsers(params)).messages;
    },
  }));

  /** Results in channel groups, first seen first (keeps the sort order) */
  const groups = createMemo(() => {
    const byChannel = new Map<string, MessageClass[]>();
    for (const message of query.data ?? []) {
      const list = byChannel.get(message.channelId) ?? [];
      list.push(message);
      byChannel.set(message.channelId, list);
    }
    return [...byChannel.entries()].map(([id, messages]) => ({
      channel: client().channels.get(id),
      messages,
    }));
  });

  /** Chip text for a filter: localised key, readable value */
  const chip = (key: string, value: string) => {
    const token = parsed().tokens.find(
      (t) => t.key === key && t.value === value,
    )!;
    let shown = value;
    if (token.key === "has")
      shown = labels.has(value.toLowerCase() as HasValue) ?? value;
    if (token.key === "pinned")
      shown = ["true", "yes", "1"].includes(value.toLowerCase())
        ? labels.yes
        : labels.no;
    if (token.key === "in") shown = `#${value}`;
    return `${labels.key(token.key)}: ${shown}`;
  };

  /** what is chosen besides the typed filters, shown as chips on phones */
  const choiceChips = () => {
    const list: { key: string; label: string; remove: () => void }[] = [];
    if (props.channel.server && scope() === "server")
      list.push({
        key: "scope",
        label: t`Whole server`,
        remove: () => setScope("channel"),
      });
    if (sort() !== "Latest")
      list.push({
        key: "sort",
        label: sort() === "Oldest" ? t`Oldest` : t`Relevance`,
        remove: () => setSort("Latest"),
      });
    return list;
  };

  return (
    <Body data-search-page={pinsList() ? undefined : ""}>
      <Show when={phone()}>
        <Show
          when={
            parsed().tokens.some((token) => token.value) || choiceChips().length
          }
        >
          <Chips aria-label={t`Filters`} data-removable>
            <For each={parsed().tokens.filter((token) => token.value)}>
              {(token) => (
                <ChipButton
                  type="button"
                  data-filter-chip
                  data-key={token.key}
                  aria-label={t`Remove filter: ${chip(token.key, token.value)}`}
                  onClick={() =>
                    props.onQuery?.(
                      removeFilter(
                        props.query.query ?? "",
                        token.key,
                        token.value,
                      ),
                    )
                  }
                >
                  <bdi>{chip(token.key, token.value)}</bdi>
                  <Icon name="x" size={14} />
                </ChipButton>
              )}
            </For>
            <For each={choiceChips()}>
              {(item) => (
                <ChipButton
                  type="button"
                  data-filter-chip
                  data-key={item.key}
                  aria-label={t`Remove filter: ${item.label}`}
                  onClick={item.remove}
                >
                  <bdi>{item.label}</bdi>
                  <Icon name="x" size={14} />
                </ChipButton>
              )}
            </For>
          </Chips>
        </Show>
      </Show>
      <Show when={!pinsList() && !phone()}>
        <Show when={props.channel.server}>
          <Row>
            <Segmented
              aria-label={t`Where to search`}
              value={effectiveScope()}
              onChange={(value) => setScope(value)}
              options={[
                { value: "channel", label: <Trans>This channel</Trans> },
                { value: "server", label: <Trans>Whole server</Trans> },
              ]}
            />
          </Row>
        </Show>
        <Show when={parsed().tokens.some((t) => t.value)}>
          <Chips aria-label={t`Filters`}>
            <For each={parsed().tokens.filter((t) => t.value)}>
              {(token) => <Chip>{chip(token.key, token.value)}</Chip>}
            </For>
          </Chips>
        </Show>
      </Show>

      <Show when={!props.query.sort && !phone()}>
        <Row>
          <Segmented
            aria-label={t`Sort results`}
            value={sort() ?? "Latest"}
            onChange={setSort}
            options={[
              { value: "Relevance", label: <Trans>Relevance</Trans> },
              { value: "Latest", label: <Trans>Latest</Trans> },
              { value: "Oldest", label: <Trans>Oldest</Trans> },
            ]}
          />
        </Row>
      </Show>

      <Show when={!pinsList() && problems().length}>
        <Empty role="alert">
          <Icon name="warning-circle" size={22} />
          <For each={problems()}>
            {(problem) => <span>{labels.problem(problem)}</span>}
          </For>
        </Empty>
      </Show>

      <Show when={!pinsList() && request().truncated}>
        <Note role="status">
          <Trans>Only the first 64 characters are searched.</Trans>
        </Note>
      </Show>

      <Show when={!pinsList() && lookingUp()}>
        <CircularProgress />
      </Show>

      <Show when={phone() && request().empty && !problems().length}>
        {/* phones: the one empty state, in the middle of the free page */}
        <Empty role="status" data-empty="search" data-middle>
          <Icon name="magnifying-glass" size={44} />
          <b>
            <Trans>Search messages</Trans>
          </b>
          <span>
            <Trans>
              Type words, or choose filters with the button beside the field.
            </Trans>
          </span>
        </Empty>
      </Show>
      <Show
        when={!pinsList() && !phone() && request().empty && !problems().length}
      >
        <Empty role="status" data-search-help>
          <Icon name="magnifying-glass" size={22} />
          <span>
            {/* the filter words read left to right in every language: in an
                Arabic line "from:" came out as ":from" */}
            <For
              each={t`Type words to search, or a filter like from:, has: or before:.`.split(
                /((?:from|has|before):)/,
              )}
            >
              {(part, index) =>
                index() % 2 ? <bdi dir="ltr">{part}</bdi> : part
              }
            </For>
          </span>
          <Help>
            <li>
              <code>from:name</code> <span>{labels.hint("from")}</span>
            </li>
            <li>
              <code>has:image</code> <span>{labels.hint("has")}</span>
            </li>
            <li>
              <code>during:2026-11-09</code>{" "}
              <span>{labels.hint("during")}</span>
            </li>
            <Show when={props.channel.server}>
              <li>
                <code>in:general</code> <span>{labels.hint("in")}</span>
              </li>
            </Show>
          </Help>
        </Empty>
      </Show>

      <Suspense fallback={<CircularProgress />}>
        <Show when={ready()}>
          <For each={groups()}>
            {(group) => (
              <section>
                <Show when={effectiveScope() === "server" && !pinsList()}>
                  <GroupTitle>
                    <Icon name="hash" size={14} />
                    <span dir="auto">
                      {group.channel?.name ?? t`Unknown channel`}
                    </span>
                  </GroupTitle>
                </Show>
                <For each={group.messages}>
                  {(message) => (
                    <a href={message.path} aria-label={t`Jump to message`}>
                      <Message message={message} isLink />
                    </a>
                  )}
                </For>
              </section>
            )}
          </For>
          {/* say so when there is nothing, instead of an empty panel */}
          <Show when={query.isError}>
            <Empty role="alert">
              <Icon name="warning-circle" size={22} />
              <span>
                <Show
                  when={rateLimited()}
                  fallback={
                    <Trans>
                      Search isn't available right now. Try again soon.
                    </Trans>
                  }
                >
                  <Trans>
                    Too many searches. Wait a moment, then try again.
                  </Trans>
                </Show>
              </span>
              <Show when={errorDetails(query.error)}>
                <details class="z-error-details">
                  <summary>
                    <Trans>Details</Trans>
                  </summary>
                  <code>{errorDetails(query.error)}</code>
                </details>
              </Show>
            </Empty>
          </Show>
          <Show when={query.isSuccess && !query.data?.length}>
            <Empty role="status">
              <Show
                when={pinsList()}
                fallback={
                  <>
                    <Icon name="magnifying-glass" size={22} />
                    <span>
                      <Show
                        when={effectiveScope() === "server"}
                        fallback={
                          <Trans>
                            No messages in this channel match your search.
                          </Trans>
                        }
                      >
                        <Trans>
                          No messages in this server match your search.
                        </Trans>
                      </Show>
                    </span>
                  </>
                }
              >
                <Icon name="push-pin" size={22} />
                <span>
                  <Trans>No pinned messages in this channel yet.</Trans>
                </span>
              </Show>
            </Empty>
          </Show>
        </Show>
      </Suspense>
    </Body>
  );
}

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    paddingBlockEnd: "12px",
    "& > section > a, & > section": { display: "block" },
    // phones: the page fills its screen, so the empty state can sit in the
    // middle of it
    "&[data-search-page]": { _phone: { flex: 1, minHeight: "100%" } },
    // phones: the page starts a little below the search field
    _phone: { paddingBlockStart: "12px" },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    paddingBlock: "40px",
    paddingInline: "16px",
    textAlign: "center",
    fontSize: "14px",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "var(--z-icon-neutral)",
    // Phones, before anything is typed: not a centred notice with a narrow
    // column of examples beside it, but one block on the page's own edge:
    // the line of help, then the filters as one card of rows.
    // phones: the one empty state of a page, in the middle of its room
    "&[data-middle]": {
      flex: 1,
      // the page under the search field's row, whatever its parent's height
      minHeight: "calc(100dvh - 180px - var(--z-safe-top, 0px))",
      justifyContent: "center",
      gap: "6px",
      padding: "48px 32px",
      "--z-icon-color": "var(--z-icon-muted)",
      "& b": {
        marginBlockStart: "8px",
        fontSize: "18px",
        fontWeight: 600,
        color: "var(--z-fg-primary)",
      },
      "& span": { lineHeight: "22px" },
    },
    _phone: {
      "&[data-search-help]": {
        alignItems: "stretch",
        gap: "10px",
        paddingBlock: "8px",
        textAlign: "start",
        "& > .z-icon": { display: "none !important" },
        "& > span": { paddingInline: "4px", lineHeight: "22px" },
      },
    },
  },
});

const Note = styled("p", {
  base: {
    margin: 0,
    paddingInline: "12px",
    fontSize: "12px",
    textAlign: "center",
    color: "var(--z-fg-muted)",
  },
});

const Help = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    margin: 0,
    marginBlockStart: "8px",
    padding: 0,
    listStyle: "none",
    textAlign: "start",
    fontSize: "13px",
    "& li": { display: "flex", flexDirection: "column", gap: "2px" },
    "& code": {
      alignSelf: "flex-start",
      direction: "ltr",
      paddingInline: "8px",
      paddingBlock: "4px",
      borderRadius: "var(--z-radius-xs)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      fontFamily: "var(--fonts-monospace, monospace)",
    },
    // phones: the filters are one card, a hairline between its rows
    _phone: {
      gap: 0,
      marginBlockStart: 0,
      borderRadius: "14px",
      overflow: "hidden",
      fontSize: "14px",
      background:
        "var(--z-sheet-group, color-mix(in srgb, var(--z-fg-primary) 5%, transparent))",
      "& li": { gap: "6px", padding: "12px 14px" },
      "& li + li": {
        borderTop: "1px solid var(--z-float-divider, var(--z-border-subtle))",
      },
      "& code": {
        fontSize: "13px",
        background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
      },
      "& li > span": { color: "var(--z-fg-secondary)" },
    },
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    // on the same start edge as the title above and the results below
    justifyContent: "flex-start",
    paddingBlock: "4px",
    paddingInline: "12px",
    // phones: each choice row takes the page's width, its choices equal
    _phone: {
      paddingInline: "16px",
      "& > [role='radiogroup']": {
        display: "grid",
        gridAutoFlow: "column",
        gridAutoColumns: "minmax(0, 1fr)",
        width: "100%",
      },
      "& [role='radio']": { height: "44px", paddingInline: "4px" },
    },
  },
});

const Chips = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    paddingInline: "12px",
  },
});

const Chip = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: "24px",
    paddingInline: "12px",
    paddingBlock: "4px",
    borderRadius: "var(--z-radius-pill)",
    border: "1px solid var(--z-border-soft)",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-primary)",
    fontSize: "12px",
  },
});

/** Phones: a chosen filter; a tap takes it away */
const ChipButton = styled("button", {
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    maxWidth: "100%",
    minHeight: "32px",
    paddingInline: "12px 8px",
    border: "none",
    borderRadius: "16px",
    background:
      "var(--z-sheet-group, color-mix(in srgb, var(--z-fg-primary) 5%, transparent))",
    color: "var(--z-fg-primary)",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 500,
    cursor: "pointer",
    "--z-icon-color": "var(--z-icon-muted)",
    // drawn 32 px, 44 to the finger
    "&::after": { content: '""', position: "absolute", inset: "-6px 0" },
    "& bdi": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    _active: {
      background: "color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
    },
    _focusVisible: {
      outline: "none",
      boxShadow: "inset 0 0 0 2px var(--z-focus)",
    },
  },
});

const GroupTitle = styled("h3", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    margin: 0,
    paddingInline: "12px",
    paddingBlock: "8px 4px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
  },
});
