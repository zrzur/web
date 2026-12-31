import { Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { useQuery } from "@tanstack/solid-query";
import { type API, serverEventChannel } from "@zrzur/sdk/solid";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { plainDescription } from "@revolt/app/interface/discover/plainText";
import { useClient } from "@revolt/client";
import { timeLocale } from "@revolt/i18n";
import { useModals } from "@revolt/modal";
import { Avatar, Button } from "@revolt/ui/components/design";
import { hour12From } from "@revolt/ui/components/design/dateTime";

import { Icon } from "@revolt/ui/icons/Icon";

import { EventCover } from "./eventCovers";
import { eventWhen } from "./eventFormat";

/** What the card shows, from the event or from its share link */
type Shown = {
  title: string;
  starts_at: string;
  ends_at?: string | null;
  status: API.ServerEventStatus;
  serverName?: string;
  serverIcon?: string;
  place?: string;
  placeIcon?: "speaker-high" | "hash" | "globe";
  cover?: API.ServerEvent["cover"];
  description?: string | null;
  /** How many take part and who made it (the event itself says it) */
  interested?: number;
  creator?: string;
  /** The event, when you can answer it */
  event?: { server: string; id: string };
  /** Where Open leads; none when only the link's page can show it */
  path: string;
};

/**
 * Card for an event link posted in chat (the app's address of an event or
 * its short share link): its picture, when it is, how many are interested,
 * the title and a few lines about it, the server and the place, and the
 * answer, in place of the website's generic preview. A link to an event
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
  const { t, i18n } = useLingui();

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
        serverIcon: preview.server
          ? client().servers.get(preview.server)?.iconURL
          : undefined,
        cover: preview.cover,
        event:
          preview.server && preview.event
            ? { server: preview.server, id: preview.event }
            : undefined,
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
      serverIcon: client().servers.get(event.server)?.iconURL,
      cover: event.cover,
      description: event.description,
      interested: event.interested_count,
      creator: event.creator,
      event: { server: event.server, id: event._id },
      placeIcon:
        event.place.type === "Voice"
          ? "speaker-high"
          : event.place.type === "Text"
            ? "hash"
            : "globe",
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
  const hour12 = () => hour12From(timeLocale()[1].formats?.LT);
  /** "Today, 23:00", "Tomorrow, 9:00", else the day and the time */
  const when = (event: Shown) => {
    const at = new Date(event.starts_at);
    const time = new Intl.DateTimeFormat(locale(), {
      numberingSystem: "latn",
      hour: "numeric",
      minute: "2-digit",
      hour12: hour12(),
    }).format(at);
    const today = new Date();
    const tomorrow = new Date();
    tomorrow.setDate(today.getDate() + 1);
    if (at.toDateString() === today.toDateString()) return t`Today, ${time}`;
    if (at.toDateString() === tomorrow.toDateString())
      return t`Tomorrow, ${time}`;
    return eventWhen(event, locale(), hour12());
  };
  const over = (event: Shown) =>
    event.status === "Completed" || event.status === "Cancelled";

  const { showError } = useModals();
  /** What was just pressed, until the server has said it */
  const [pressed, setPressed] = createSignal<boolean>();
  const answer = (event: Shown) =>
    event.event && client().serverEvents.answerOf(event.event.id)?.answer;
  const interested = (event: Shown) =>
    pressed() ?? (answer(event) === "Going" || answer(event) === "Maybe");

  /** Say that you are interested, or take it back */
  async function toggle(event: Shown) {
    if (!event.event || pressed() !== undefined) return;
    const { server, id } = event.event;
    const next = !interested(event);
    setPressed(next);
    try {
      if (next) await client().serverEvents.setAnswer(server, id, "Maybe");
      else await client().serverEvents.withdraw(server, id);
    } catch (error) {
      showError(error);
    } finally {
      setPressed(undefined);
    }
  }

  return (
    <Switch
      fallback={
        <Plain data-event-link-card data-state="loading" aria-busy="true">
          <Trans>Loading…</Trans>
        </Plain>
      }
    >
      <Match when={shown()}>
        {(event) => (
          <Base
            data-event-link-card
            data-state="event"
            onClick={() => navigate(event().path)}
          >
            <Show when={event().cover}>
              <CoverBox>
                <EventCover
                  event={{ _id: event().event?.id ?? "", cover: event().cover }}
                />
              </CoverBox>
            </Show>
            <Body>
              <Head>
                <When data-quiet={over(event()) || undefined}>
                  <Icon name="calendar" size={18} />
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
                </When>
                <Show when={event().creator}>
                  {(id) => (
                    <Avatar
                      size={20}
                      src={client().users.get(id())?.avatarURL}
                      fallback={client().users.get(id())?.username ?? ""}
                    />
                  )}
                </Show>
                <Show when={event().interested !== undefined}>
                  <Count>
                    <Icon name="users" size={12} />
                    {event().interested}
                  </Count>
                </Show>
              </Head>
              <div>
                <Name dir="auto">{event().title}</Name>
                <Show when={plainDescription(event().description ?? "")}>
                  {(words) => <About dir="auto">{words()}</About>}
                </Show>
              </div>
              <Foot>
                <Avatar
                  size={40}
                  shape="rounded-square"
                  src={event().serverIcon}
                  fallback={event().serverName ?? ""}
                />
                <Info>
                  <ServerName>
                    <bdi>{event().serverName}</bdi>
                  </ServerName>
                  <Show when={event().place}>
                    <Place>
                      <Icon name={event().placeIcon ?? "globe"} size={12} />
                      <bdi>{event().place}</bdi>
                    </Place>
                  </Show>
                </Info>
                <div class={action} onClick={(e) => e.stopPropagation()}>
                  <Show
                    when={event().event && event().status === "Scheduled"}
                    fallback={
                      <Button
                        variant={
                          event().status === "Active" ? "filled" : "tonal"
                        }
                        onPress={() => navigate(event().path)}
                      >
                        <Trans>View event</Trans>
                      </Button>
                    }
                  >
                    <Button
                      variant={interested(event()) ? "filled" : "tonal"}
                      aria-pressed={interested(event())}
                      onPress={() => void toggle(event())}
                    >
                      <Icon name="bell" size={16} />
                      <Show
                        when={
                          answer(event()) === "Going" && interested(event())
                        }
                        fallback={<Trans>Interested</Trans>}
                      >
                        <Trans context="event answer">Going</Trans>
                      </Show>
                    </Button>
                  </Show>
                </div>
              </Foot>
            </Body>
          </Base>
        )}
      </Match>
      <Match when={query.isError}>
        <Plain data-event-link-card data-state="missing">
          <Trans>
            This event is not there any more, or you can't see where it takes
            place.
          </Trans>
        </Plain>
      </Match>
    </Switch>
  );
}

/** One line in a card: loading, or an event you can't see */
const Plain = styled("div", {
  base: {
    width: "432px",
    maxWidth: "100%",
    marginBlock: "4px",
    padding: "16px",
    borderRadius: "8px",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-muted)",
  },
});

const Base = styled("div", {
  base: {
    // the width of every link card (event, gift, bot)
    width: "432px",
    maxWidth: "100%",
    marginBlock: "4px",
    overflow: "hidden",
    borderRadius: "8px",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    cursor: "pointer",
    transition: "border-color var(--transitions-fast)",
    _hover: { borderColor: "var(--z-border-strong)" },
    _phone: { maxWidth: "100%" },
  },
});

const CoverBox = styled("div", {
  base: { height: "164px", borderBottom: "var(--z-box-border)" },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
  },
});

const Head = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "8px" },
});

const When = styled("div", {
  base: {
    flex: "1 1 0",
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "14px",
    lineHeight: "20px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    "& .z-icon": { flexShrink: 0, "--z-icon-color": "var(--z-accent)" },
    "&[data-quiet]": { color: "var(--z-fg-muted)" },
    "&[data-quiet] .z-icon": { "--z-icon-color": "var(--z-fg-muted)" },
  },
});

const Count = styled("span", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "4px",
    height: "20px",
    paddingInline: "8px",
    borderRadius: "6px",
    background: "var(--z-bg-input)",
    fontSize: "12px",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
    color: "var(--z-fg-primary)",
    "& .z-icon": { color: "var(--z-fg-secondary)" },
  },
});

const Name = styled("div", {
  base: {
    fontSize: "20px",
    lineHeight: "26px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    overflowWrap: "anywhere",
  },
});

const About = styled("div", {
  base: {
    marginTop: "6px",
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    lineClamp: 3,
    overflowWrap: "anywhere",
  },
});

const Foot = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "12px" },
});

const Info = styled("div", {
  base: {
    flex: "1 1 0",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});

const ServerName = styled("div", {
  base: {
    fontSize: "14px",
    lineHeight: "18px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Place = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-secondary)",
    "& .z-icon": { flexShrink: 0 },
    "& bdi": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const action = css({
  flexShrink: 0,
  _phone: { "& > button": { minHeight: "44px" } },
});

const Live = styled("span", {
  base: { color: "var(--z-live)" },
});
