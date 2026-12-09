import { Match, Show, Switch } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { useQuery } from "@tanstack/solid-query";
import { type API, serverEventChannel } from "@zrzur/sdk/solid";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { timeLocale } from "@revolt/i18n";
import { Button } from "@revolt/ui/components/design";
import { hour12From } from "@revolt/ui/components/design/dateTime";

import { DateMark } from "./dateMark";
import { eventDay, eventWhen } from "./eventFormat";

/** What the card shows, from the event or from its share link */
type Shown = {
  title: string;
  starts_at: string;
  ends_at?: string | null;
  status: API.ServerEventStatus;
  serverName?: string;
  place?: string;
  /** Where Open leads; none when only the link's page can show it */
  path: string;
};

/**
 * Card for an event link posted in chat (the app's address of an event or
 * its short share link): the day, the title, when and where, and a way to
 * open it, in place of the website's generic preview. A link to an event
 * you can't see says so, never anything about the event.
 */
export function EventLinkCard(props: {
  server?: string;
  id?: string;
  share?: string;
  path: string;
}) {
  const client = useClient();
  const navigate = useNavigate();
  const { i18n } = useLingui();

  const query = useQuery(() => ({
    queryKey: ["event-link", props.server, props.id, props.share],
    queryFn: async (): Promise<Shown> => {
      if (props.server && props.id) {
        const event =
          client().serverEvents.get(props.id) ??
          (await client().serverEvents.fetch(props.server, props.id));
        return fromEvent(event);
      }
      const preview = await client().serverEvents.fetchByLink(props.share!);
      return {
        title: preview.title,
        starts_at: preview.starts_at,
        ends_at: preview.ends_at,
        status: preview.status,
        serverName: preview.server_name,
        path:
          preview.server && preview.event
            ? `/server/${preview.server}/events/${preview.event}`
            : props.path,
      };
    },
    retry: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  }));

  /** The event as the store keeps it, so a change shows at once */
  function fromEvent(event: API.ServerEvent): Shown {
    const channel = serverEventChannel(event.place);
    return {
      title: event.title,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      status: event.status,
      serverName: client().servers.get(event.server)?.name,
      place:
        event.place.type === "External"
          ? event.place.location
          : channel
            ? client().channels.get(channel)?.name
            : undefined,
      path: `/server/${event.server}/events/${event._id}`,
    };
  }
  const shown = (): Shown | undefined => {
    const kept = props.id ? client().serverEvents.get(props.id) : undefined;
    return kept ? fromEvent(kept) : query.data;
  };

  const locale = () => i18n().locale ?? "en";
  const day = (event: Shown) => eventDay(event.starts_at, locale());
  const when = (event: Shown) =>
    eventWhen(event, locale(), hour12From(timeLocale()[1].formats?.LT));
  const over = (event: Shown) =>
    event.status === "Completed" || event.status === "Cancelled";

  return (
    <Base
      data-event-link-card
      data-state={shown() ? "event" : query.isError ? "missing" : "loading"}
    >
      <Switch
        fallback={
          <Info aria-busy="true">
            <Line>
              <Trans>Loading…</Trans>
            </Line>
          </Info>
        }
      >
        <Match when={shown()}>
          {(event) => (
            <>
              <DateMark
                class={mark}
                data-quiet={over(event()) || undefined}
                aria-hidden="true"
              >
                <b>{day(event()).day}</b>
                <small>{day(event()).month}</small>
              </DateMark>
              <Info>
                <Name dir="auto">{event().title}</Name>
                <Line>
                  <Switch fallback={<time>{when(event())}</time>}>
                    <Match when={event().status === "Active"}>
                      <Live>
                        <Trans>Happening now</Trans>
                      </Live>
                    </Match>
                    <Match when={event().status === "Cancelled"}>
                      <Trans>This event was called off.</Trans>
                    </Match>
                    <Match when={event().status === "Completed"}>
                      <Trans>Ended</Trans>
                    </Match>
                  </Switch>
                </Line>
                <Show when={event().serverName || event().place}>
                  <Line>
                    <bdi>
                      {[event().serverName, event().place]
                        .filter(Boolean)
                        .join(" · ")}
                    </bdi>
                  </Line>
                </Show>
              </Info>
              <div class={action}>
                <Button
                  variant={event().status === "Active" ? "filled" : "tonal"}
                  onPress={() => navigate(event().path)}
                >
                  <Trans>View event</Trans>
                </Button>
              </div>
            </>
          )}
        </Match>
        <Match when={query.isError}>
          <Info>
            <Line>
              <Trans>
                This event is not there any more, or you can't see where it
                takes place.
              </Trans>
            </Line>
          </Info>
        </Match>
      </Switch>
    </Base>
  );
}

const Base = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "12px",

    maxWidth: "420px",
    minHeight: "72px",
    marginBlock: "4px",
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    _phone: { maxWidth: "100%", padding: "12px", rowGap: "12px" },

    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
  },
});

const mark = css({
  flexShrink: 0,
  width: "48px !important",
  minHeight: "48px !important",
});

const action = css({
  flexShrink: 0,
  marginInlineStart: "auto",
  _phone: {
    flexBasis: "100%",
    marginInlineStart: 0,
    "& > button": { width: "100%", minHeight: "44px" },
  },
});

const Info = styled("div", {
  base: {
    flex: "1 1 160px",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});

const Name = styled("div", {
  base: {
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Line = styled("div", {
  base: {
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-muted)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Live = styled("span", {
  base: { color: "var(--z-live)", fontWeight: 600 },
});
