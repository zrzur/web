/**
 * Under a message that is a link to an activity and nothing else: what it
 * is, whether it runs, and the way in. Nothing opens by itself.
 */
import {
  Match,
  Show,
  Switch,
  createEffect,
  createResource,
  createSignal,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Button } from "@revolt/ui/components/design/Button";

import { activityApi, errorType } from "./api";
import { openableHere } from "./Banner";
import { compare, goInto, showStart } from "./flow";
import type { AnywhereLink, InviteLink } from "./links";
import { isChatPlace, mayRunIn } from "./mayRun";
import { ActivitySign, Cover, Line, useFile } from "./parts";
import { activityZone } from "./place";
import {
  fetchRoom,
  offeredIn,
  runningIn,
  session,
  standsIn,
  using,
} from "./store";
import type { AppCard, LinkCard as Linked } from "./types";
import { kindName, startProblem } from "./words";

/** Cards already asked for; a chat may show the same link many times */
const cards = new Map<string, Promise<AppCard>>();
function cardOf(app: string) {
  let card = cards.get(app);
  if (!card) {
    card = activityApi(using()!.client).card(app);
    cards.set(app, card);
    card.catch(() => cards.delete(app));
  }
  return card;
}

export default function ActivityMessageCard(props: {
  link: { room: InviteLink } | { anywhere: AnywhereLink };
  /** where the message stands: an activity of a chat may open there */
  channel?: string;
}) {
  return (
    <Show when={using()}>
      <Switch>
        <Match when={"room" in props.link && props.link.room}>
          {(link) => <RoomCard link={link()} />}
        </Match>
        <Match when={"anywhere" in props.link && props.link.anywhere}>
          {(link) => <AppLinkCard link={link()} channel={props.channel} />}
        </Match>
      </Switch>
    </Show>
  );
}

export function RoomCard(props: {
  link: InviteLink;
  /** the box this stands in closes with the press */
  pressed?: () => void;
}) {
  const client = useClient();
  // only a room this person sees; the link may name any
  const channel = () => {
    const ch = client().channels.get(props.link.channel);
    return ch?.serverId === props.link.server && mayRunIn(client(), ch)
      ? ch
      : undefined;
  };
  createEffect(() => channel() && void fetchRoom(props.link.channel));
  const [card] = createResource(
    () => (channel() && props.link.app) || undefined,
    (app) => cardOf(app).catch(() => undefined),
  );
  const how = () => {
    if (!offeredIn(props.link.channel)) return undefined;
    return compare(
      props.link.kind,
      props.link.app,
      runningIn(props.link.channel),
    );
  };
  const inside = () => session()?.channel === props.link.channel;
  const chat = () => isChatPlace(channel());
  const mayJoin = () =>
    (!chat() || !!channel()?.havePermission("SendMessage")) &&
    (props.link.kind === "watch" || !!activityZone());
  const running = () =>
    runningIn(props.link.channel).find(
      (a) =>
        a.kind === props.link.kind &&
        (a.kind !== "app" || a.app?.app_id === props.link.app),
    );
  const name = () =>
    running()?.app?.name ?? card()?.name ?? kindName(props.link.kind);
  return (
    <Show when={channel()}>
      {(ch) => (
        <Card data-activity-invite={how() ?? "unknown"} boxed={!!props.pressed}>
          <ActivitySign
            kind={props.link.kind}
            name={name()}
            icon={running()?.app?.icon ?? card()?.icon}
            size={44}
          />
          <Lines>
            <Line look="name">{name()}</Line>
            <Line look="quiet">
              {ch().name} · {ch().server?.name}
            </Line>
            <Show when={how() === "other"}>
              <Line look="quiet">
                <Trans>Something else is open there</Trans>
              </Line>
            </Show>
            <Show when={how() === "nothing"}>
              <Line look="quiet">
                <Trans>Not open now</Trans>
              </Line>
            </Show>
            <Show
              when={
                how() === "runs" &&
                !inside() &&
                !chat() &&
                !standsIn(props.link.channel)
              }
            >
              <Line look="quiet">
                <Trans>Joining puts you in the call</Trans>
              </Line>
            </Show>
          </Lines>
          <Show
            when={
              how() === "runs" &&
              !inside() &&
              mayJoin() &&
              openableHere(running()!)
            }
          >
            <Button
              size="sm"
              variant="filled"
              data-activity="invite-join"
              onPress={() => {
                void goInto({
                  channel: props.link.channel,
                  kind: props.link.kind,
                  app: props.link.app,
                  came: props.link.came,
                });
                props.pressed?.();
              }}
            >
              <Trans>Join</Trans>
            </Button>
          </Show>
          <Show
            when={
              how() === "nothing" &&
              props.link.kind === "app" &&
              mayJoin() &&
              card()
            }
          >
            {(app) => (
              <Button
                size="sm"
                variant="filled"
                data-activity="invite-start"
                onPress={() => {
                  void goInto({
                    channel: props.link.channel,
                    kind: "app",
                    app: props.link.app,
                    came: props.link.came,
                    start: app(),
                  });
                  props.pressed?.();
                }}
              >
                <Trans>Start</Trans>
              </Button>
            )}
          </Show>
        </Card>
      )}
    </Show>
  );
}

function AppLinkCard(props: { link: AnywhereLink; channel?: string }) {
  const { t } = useLingui();
  const file = useFile();
  const [error, setError] = createSignal<string>();
  const [got] = createResource(
    () => props.link,
    async (link): Promise<Linked | { app: AppCard } | undefined> => {
      try {
        return link.link
          ? await activityApi(using()!.client).linkCard(link.app, link.link)
          : { app: await cardOf(link.app) };
      } catch {
        return undefined;
      }
    },
  );
  const words = () => (got() as Partial<Linked> | undefined)?.link;
  /** The call the person is in, else the chat they read this in */
  const where = () => {
    const by = using();
    const call = by?.callRoom();
    if (call) return call;
    const ch = by?.client.channels.get(props.channel ?? "");
    return ch && isChatPlace(ch) && mayRunIn(by!.client, ch)
      ? ch.id
      : undefined;
  };
  async function open() {
    const app = got()?.app;
    if (!app) return;
    setError(undefined);
    const came = {
      ...props.link.came,
      custom: words()?.custom_id ?? props.link.came.custom,
    };
    const at = where();
    if (!at) return void using()?.show({ view: "card", card: app, came });
    try {
      await showStart(at, app, { came });
    } catch (e) {
      setError(startProblem(errorType(e)));
    }
  }
  return (
    <Show when={activityZone() && got()}>
      {(g) => (
        <Card tall data-activity-link>
          <Show
            when={file(words()?.picture)}
            fallback={
              <Cover
                kind="app"
                name={g().app.name}
                file={g().app.cover}
                icon={g().app.icon}
                colour={g().app.colour}
              />
            }
          >
            {(src) => <Wide src={src()} alt="" loading="lazy" />}
          </Show>
          <Foot>
            <Lines>
              <Line look="name">{words()?.title || g().app.name}</Line>
              <Show when={words()?.description}>
                <Line look="quiet">{words()!.description}</Line>
              </Show>
              <Show when={words()?.title}>
                <Line look="quiet">{g().app.name}</Line>
              </Show>
              <Show when={error()}>
                <Line look="quiet">{error()}</Line>
              </Show>
            </Lines>
            <Button size="sm" variant="filled" onPress={() => void open()}>
              {t({ context: "activity", message: "Play" })}
            </Button>
          </Foot>
        </Card>
      )}
    </Show>
  );
}

const Card = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginBlockStart: "6px",
    padding: "12px",
    width: "100%",
    maxWidth: "420px",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-primary)",
    fontSize: "14px",
  },
  variants: {
    tall: { true: { flexDirection: "column", alignItems: "stretch" } },
    // as wide as the box it stands in
    boxed: { true: { marginBlockStart: "0", maxWidth: "none" } },
  },
});
const Lines = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});
const Foot = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "12px" },
});
const Wide = styled("img", {
  base: {
    width: "100%",
    aspectRatio: "16 / 9",
    objectFit: "cover",
    borderRadius: "8px",
  },
});
