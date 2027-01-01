/** What is planned in your servers, soonest first */
import {
  For,
  Show,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { API } from "@zrzur/sdk/solid";
import { css, cx } from "styled-system/css";

import { useClient } from "@revolt/client";
import { timeLocale } from "@revolt/i18n";
import { useNavigate } from "@revolt/routing";
import { hour12From } from "@revolt/ui/components/design/dateTime";

import { eventsEnabled } from "../../events/EventsLink";
import { DateMark } from "../../events/dateMark";
import { eventDay, eventWhen } from "../../events/eventFormat";
import { Cut, rowClass } from "../looks";

import { twoLines } from "./People";
import { EVENTS_EVERY, ahead } from "./logic";
import {
  type WidgetProps,
  Heading,
  Quiet,
  WidgetBox,
  scroller,
} from "./shared";

type ServerEvent = API.ServerEvent;
type Answer = { account: string; at: number; ids?: string[]; failed?: boolean };
// the last answer, for every events widget and for when it is drawn again
const [answer, setAnswer] = createSignal<Answer>();

export function ComingEvents(_props: WidgetProps) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const [now, setNow] = createSignal(Date.now());

  onMount(() => {
    let timer: ReturnType<typeof setTimeout>;
    // asked only while drawn, at most every ten minutes, and again at once
    // for another account
    const ask = async () => {
      setNow(Date.now());
      const account = client().user?.id ?? "";
      const last = answer();
      const age = last?.account === account ? Date.now() - last.at : Infinity;
      timer = setTimeout(ask, Math.max(EVENTS_EVERY - age, 0) || EVENTS_EVERY);
      if (age < EVENTS_EVERY) return;
      if (!eventsEnabled(client()))
        return setAnswer({ account, at: Date.now(), ids: [] });
      const asked: Answer = { account, at: Date.now() };
      setAnswer({
        ...asked,
        ids: last?.account === account ? last.ids : undefined,
      });
      const found = await client()
        .serverEvents.fetchMine({ limit: 40 })
        .then(
          (page) => ({ ids: page.events.map((event) => event._id) }),
          () => ({ failed: true }),
        );
      if (answer()?.at === asked.at && answer()?.account === account)
        setAnswer({ ...asked, ...found });
    };
    void ask();
    onCleanup(() => clearTimeout(timer));
  });

  const mine = () => {
    const value = answer();
    return value?.account === (client().user?.id ?? "") ? value : undefined;
  };
  // by id, so a change told by the server shows at once
  const list = createMemo(() =>
    ahead(
      (mine()?.ids ?? [])
        .map((id) => client().serverEvents.get(id))
        .filter((event): event is ServerEvent => !!event),
      now(),
    ),
  );
  const locale = () => i18n().locale || "en";
  const when = (event: ServerEvent) =>
    eventWhen(event, locale(), hour12From(timeLocale()[1].formats?.LT));

  return (
    <WidgetBox data-widget="events">
      <Heading icon="calendar" onOpen={() => navigate("/events")}>
        <Trans>Coming events</Trans>
      </Heading>
      <Show
        when={list().length}
        fallback={
          <Quiet>
            <Show when={mine()?.ids || mine()?.failed}>
              {mine()?.failed
                ? t`The events could not be loaded.`
                : t`Nothing is planned in your servers.`}
            </Show>
          </Quiet>
        }
      >
        <div
          class={cx(scroller, rows)}
          use:scrollable={{ direction: "y", showOnHover: true }}
        >
          <For each={list()}>
            {(event) => {
              const day = () => eventDay(event.starts_at, locale());
              const server = () => client().servers.get(event.server)?.name;
              return (
                <button
                  type="button"
                  class={cx(rowClass, eventRow)}
                  onClick={() =>
                    navigate(`/server/${event.server}/events/${event._id}`)
                  }
                >
                  <DateMark aria-hidden="true">
                    <b>{day().day}</b>
                    <small>{day().month}</small>
                  </DateMark>
                  <span class={twoLines}>
                    <Cut>
                      <strong>
                        <bdi>{event.title}</bdi>
                      </strong>
                    </Cut>
                    <Cut>
                      <small>
                        {when(event)}
                        <Show when={server()}>
                          {" · "}
                          <bdi>{server()}</bdi>
                        </Show>
                      </small>
                    </Cut>
                  </span>
                  <Show when={event.status === "Active"}>
                    <i class={live} />
                  </Show>
                </button>
              );
            }}
          </For>
        </div>
      </Show>
    </WidgetBox>
  );
}

const rows = css({ display: "flex", flexDirection: "column", gap: "2px" });
const eventRow = css({ height: "52px", flexShrink: 0 });
const live = css({
  flexShrink: 0,
  width: "8px",
  height: "8px",
  borderRadius: "50%",
  background: "var(--z-live, var(--z-danger))",
});
