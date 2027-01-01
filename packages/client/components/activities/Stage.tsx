/**
 * The place of the activity the person is in: its page or video (drawn by
 * ActivityLayer.tsx over the place kept here) and, for "watch together", what plays
 * and what comes next.
 */
import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Slider } from "@revolt/ui/components/design/Slider";
import { Toggle } from "@revolt/ui/components/design/Toggle";

import { linkHere } from "./doings";
import {
  ActivitySign,
  Cover,
  Faces,
  Line,
  SmallButton,
  TestMark,
  signOf,
} from "./parts";
import {
  canWholeScreen,
  keepPlace,
  toggleWholeScreen,
  wholeScreen,
} from "./place-in-page";
import {
  failed,
  isTest,
  leave,
  length,
  loaded,
  maySteer,
  mine,
  problem,
  seekTo,
  seeking,
  serverNow,
  session,
  setProblem,
  setVolume,
  steer,
  using,
  volume,
} from "./store";
import type { WatchItem } from "./types";
import { momentOf } from "./watchPlayer";
import { clockWord, nameOf, problemText } from "./words";

/** From this width the list stands beside the picture */
const WIDE = 760;

export function ActivityStage() {
  const { t } = useLingui();
  const client = useClient();
  let whole!: HTMLDivElement;
  let place!: HTMLDivElement;
  const [width, setWidth] = createSignal(0);
  const [list, setList] = createSignal<boolean>();
  onMount(() => {
    onCleanup(keepPlace(place));
    const sized = new ResizeObserver(() => setWidth(whole.clientWidth));
    sized.observe(whole);
    onCleanup(() => sized.disconnect());
  });

  const a = () => mine();
  const watch = () => a()?.watch;
  const server = () =>
    client().channels.get(session()?.channel ?? "")?.serverId;
  const nothingOn = () => a()?.kind === "watch" && !watch()?.current;
  const wide = () => width() >= WIDE;
  const listOpen = () => list() ?? (nothingOn() || wide());
  const wrong = () => {
    const p = problem();
    return p?.channel === session()?.channel ? p?.what : undefined;
  };

  return (
    <Whole ref={whole} data-activity-stage={a()?.kind}>
      <Head />
      <Middle wide={wide()}>
        <Place ref={place} data-activity-place>
          <Switch
            fallback={
              <Show when={a()}>
                {(a) => (
                  <Coming>
                    <div style={{ width: "min(288px, 100%)" }}>
                      <Cover
                        {...signOf(a())}
                        file={a().app?.cover}
                        colour={a().app?.colour}
                      />
                    </div>
                    <strong>{nameOf(a())}</strong>
                    <span>
                      <Trans>Loading…</Trans>
                    </span>
                  </Coming>
                )}
              </Show>
            }
          >
            <Match when={wholeScreen()}>
              <span />
            </Match>
            <Match when={failed()}>
              <Says>
                <Trans>
                  This video can't be played here. The others may still see it.
                </Trans>
              </Says>
            </Match>
            <Match when={nothingOn()}>
              <Says>
                <Show
                  when={maySteer()}
                  fallback={
                    <Trans>Nothing is on. The host adds a video.</Trans>
                  }
                >
                  <Trans>Nothing is on. Add a video.</Trans>
                </Show>
              </Says>
            </Match>
            <Match when={loaded()}>
              <span />
            </Match>
          </Switch>
        </Place>
        <Show when={a()?.kind === "watch" && listOpen()}>
          <WatchList wide={wide()} server={server()} />
        </Show>
      </Middle>
      <Show when={wrong() && a()?.kind !== "watch"}>
        <Note role="alert">
          <span>{problemText(wrong()!)}</span>
          <SmallButton
            icon="x"
            label={t`Close`}
            onPress={() => setProblem(undefined)}
          />
        </Note>
      </Show>
      <Show when={a()?.kind === "watch"}>
        <WatchBar open={listOpen()} onList={() => setList(!listOpen())} />
      </Show>
    </Whole>
  );
}

/** Its name, who is in it, and what one can do with it */
function Head() {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const channel = () => client().channels.get(session()?.channel ?? "");
  const blamed = () => {
    const a = mine();
    const me = client().user?.id;
    if (a?.kind === "app" && a.app)
      return { type: "Application" as const, id: a.app.app_id };
    const by = a?.watch?.current?.added_by;
    return by && by !== me ? { type: "User" as const, id: by } : undefined;
  };
  return (
    <Show when={mine()}>
      {(a) => (
        <HeadRow>
          <ActivitySign {...signOf(a())} size={24} />
          {/* cut at its own end, and only after who made it */}
          <Line look="name" dir="auto">
            {nameOf(a())}
          </Line>
          <Show when={a().app?.developer}>
            <Line look="quiet" style={{ "flex-shrink": 99 }}>
              <Trans>by {a().app!.developer}</Trans>
            </Line>
          </Show>
          <Show when={isTest(a())}>
            <TestMark>
              <Trans>In testing</Trans>
            </TestMark>
          </Show>
          <span style={{ flex: 1 }} />
          <Faces people={a().people} server={channel()?.serverId} />
          <Show when={blamed()}>
            {(who) => (
              <SmallButton
                icon="flag"
                label={t`Report ${nameOf(a())}`}
                onPress={() => {
                  const { type, id } = who();
                  const user = client().users.get(id);
                  if (type === "User" && user)
                    openModal({
                      type: "report_content",
                      client: client(),
                      target: user,
                    });
                  else
                    openModal({
                      type: "report_content",
                      client: client(),
                      target: { kind: type, id, label: nameOf(a()) },
                    });
                }}
              />
            )}
          </Show>
          <Show when={channel()?.serverId}>
            <SmallButton
              icon="user-plus"
              label={t`Invite to the activity`}
              data-activity="invite"
              onPress={() =>
                using()?.show({
                  view: "share",
                  what: "invite",
                  words: null,
                  link: linkHere(session()!),
                })
              }
            />
          </Show>
          <Show when={canWholeScreen()}>
            <SmallButton
              icon="arrows-out"
              label={t`Full screen`}
              onPress={() => void toggleWholeScreen()}
            />
          </Show>
          <SmallButton
            icon="sign-out"
            label={t`Leave the activity`}
            data-activity="leave"
            onPress={() => leave()}
          />
        </HeadRow>
      )}
    </Show>
  );
}

// ------------------------------------------------------- watch together

function WatchBar(props: { open: boolean; onList: () => void }) {
  const { t } = useLingui();
  const w = () => mine()?.watch;
  const [tick, setTick] = createSignal(0);
  onMount(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 500);
    onCleanup(() => clearInterval(timer));
  });
  const whole = () => {
    const l = length();
    return l && l.id === w()?.current?._id ? l.ms : 0;
  };
  const at = () => {
    tick();
    const now = w();
    if (!now?.current) return 0;
    const ms = momentOf(now, serverNow());
    return whole() ? Math.min(ms, whole()) : ms;
  };
  const off = () => !w()?.current || !maySteer();
  const quiet = () => volume() <= 0;
  return (
    <BarRow>
      <SmallButton
        icon={w()?.playing ? "pause" : "play"}
        label={w()?.playing ? t`Pause for everyone` : t`Play for everyone`}
        disabled={off()}
        data-activity="play"
        onPress={() =>
          void steer({
            do: w()?.playing ? "pause" : "play",
            position_ms: Math.round(at()),
          })
        }
      />
      <SmallButton
        icon="caret-double-right"
        label={t`Skip`}
        disabled={off()}
        onPress={() => void steer({ do: "next", id: w()!.current!._id })}
      />
      <Clock>{clockWord(seeking() ?? at())}</Clock>
      <Moment inert={!whole() || !maySteer() ? true : undefined}>
        <Slider
          min={0}
          max={1000}
          value={
            whole() ? Math.round(((seeking() ?? at()) / whole()) * 1000) : 0
          }
          labelFormatter={() => ""}
          aria-label={t`Position in the video`}
          onInput={(e) =>
            seekTo(Math.round((e.currentTarget.value / 1000) * whole()))
          }
        />
      </Moment>
      <Clock>{clockWord(whole())}</Clock>
      <SmallButton
        icon={quiet() ? "speaker-slash" : "speaker-high"}
        label={quiet() ? t`Sound on` : t`Sound off`}
        onPress={() => setVolume(quiet() ? 1 : 0)}
      />
      <Loud>
        <Slider
          min={0}
          max={100}
          value={Math.round(volume() * 100)}
          labelFormatter={() => ""}
          aria-label={t`Volume`}
          onInput={(e) => setVolume(e.currentTarget.value / 100)}
        />
      </Loud>
      <SmallButton
        icon="list-bullets"
        label={props.open ? t`Hide the list` : t`Show the list`}
        pressed={props.open}
        onPress={props.onList}
      />
    </BarRow>
  );
}

const titleOf = (item: WatchItem) =>
  item.title?.trim() ||
  (item.source === "youtube"
    ? `youtu.be/${item.media}`
    : (item.media.split("/").pop() ?? ""));

function WatchList(props: { wide: boolean; server?: string }) {
  const { t } = useLingui();
  const client = useClient();
  const [link, setLink] = createSignal("");
  const w = () => mine()?.watch;
  const rows = () => [
    ...(w()?.current ? [{ item: w()!.current!, now: true }] : []),
    ...(w()?.next ?? []).map((item) => ({ item, now: false })),
  ];
  const isHost = () => mine()?.host === client().user?.id;
  const name = (id: string) =>
    (props.server
      ? client().serverMembers.getByKey({ server: props.server, user: id })
          ?.displayName
      : undefined) ??
    client().users.get(id)?.displayName ??
    "";
  const wrong = () => {
    const p = problem();
    return p?.channel === session()?.channel ? p?.what : undefined;
  };
  // the list is where the next video comes from: its error goes when typing
  createEffect(() => link() && setProblem(undefined));

  return (
    <List wide={props.wide} data-activity-list>
      <Show when={maySteer()}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const to = link().trim();
            if (!to) return;
            setLink("");
            void steer({ do: "add", link: to });
          }}
        >
          <Field
            type="text"
            dir="ltr"
            inputMode="url"
            autocomplete="off"
            maxLength={2000}
            value={link()}
            placeholder={t`YouTube link, or a video sent in a message`}
            aria-label={t`YouTube link, or a video sent in a message`}
            onInput={(e) => setLink(e.currentTarget.value)}
          />
        </form>
      </Show>
      <Show when={wrong()}>
        <Wrong role="alert">{problemText(wrong()!)}</Wrong>
      </Show>
      <Items>
        <For each={rows()}>
          {({ item, now }) => (
            <Item now={now} aria-current={now ? "true" : undefined}>
              <Names>
                <Line title={titleOf(item)}>{titleOf(item)}</Line>
                <small>{name(item.added_by)}</small>
              </Names>
              <Show when={!now && maySteer()}>
                <SmallButton
                  icon="play"
                  label={t`Play now`}
                  onPress={() => void steer({ do: "pick", id: item._id })}
                />
                <SmallButton
                  icon="trash"
                  label={t`Remove`}
                  onPress={() => void steer({ do: "remove", id: item._id })}
                />
              </Show>
            </Item>
          )}
        </For>
      </Items>
      <Show when={isHost()}>
        <HostOnly>
          <span id="activity-host-only">
            <Trans>Only the host controls what plays</Trans>
          </span>
          <Toggle
            checked={!!w()?.host_only}
            aria-labelledby="activity-host-only"
            onChange={(on) => void steer({ do: "host_only", on })}
          />
        </HostOnly>
      </Show>
    </List>
  );
}

const Whole = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    width: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    cursor: "default",
  },
});
const HeadRow = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "44px",
    minWidth: 0,
    paddingInline: "4px",
  },
});
const Middle = styled("div", {
  base: { flex: 1, minHeight: 0, display: "flex", gap: "12px" },
  variants: {
    wide: { true: {}, false: { flexDirection: "column" } },
  },
});
const Place = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    display: "grid",
    placeItems: "center",
    overflow: "hidden",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
  },
});
const Coming = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "16px",
    maxWidth: "100%",
    fontSize: "14px",
    color: "var(--z-fg-secondary)",
    "& strong": {
      fontSize: "18px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
  },
});
const Says = styled("p", {
  base: {
    margin: 0,
    paddingInline: "24px",
    textAlign: "center",
    fontSize: "16px",
    color: "var(--z-fg-secondary)",
  },
});
const Note = styled("div", {
  base: {
    alignSelf: "center",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "14px",
    color: "var(--z-danger)",
  },
});
const BarRow = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    paddingInline: "4px",
  },
});
const Clock = styled("span", {
  base: {
    flexShrink: 0,
    fontSize: "13px",
    fontVariantNumeric: "tabular-nums",
    color: "var(--z-fg-secondary)",
  },
});
// a video runs from left to right, like its picture
const Moment = styled("div", {
  base: { flex: 1, minWidth: 0, "&[inert]": { opacity: 0.4 } },
});
const Loud = styled("div", {
  base: { flexShrink: 0, width: "96px", _phone: { display: "none" } },
});
const List = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "12px",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
  },
  variants: {
    wide: { true: { width: "300px" }, false: { height: "168px" } },
  },
});
const Field = styled("input", {
  base: {
    width: "100%",
    height: "44px",
    paddingInline: "12px",
    border: "1px solid var(--z-field-border)",
    borderRadius: "10px",
    background: "var(--z-field-bg)",
    color: "var(--z-fg-primary)",
    font: "inherit",
    fontSize: "14px",
    _focusVisible: {
      outline: "none",
      boxShadow: "var(--z-field-focus-shadow)",
    },
    _phone: { fontSize: "16px" },
  },
});
const Wrong = styled("div", {
  base: {
    fontSize: "13px",
    color: "var(--z-danger)",
  },
});
const Items = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    overflowY: "auto",
  },
});
const Item = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    minHeight: "48px",
    paddingInline: "8px",
    borderRadius: "10px",
    border: "1px solid transparent",
  },
  variants: { now: { true: { borderColor: "var(--z-accent)" }, false: {} } },
});
const Names = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    fontSize: "14px",
    "& small": { fontSize: "12px", color: "var(--z-fg-secondary)" },
  },
});
const HostOnly = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    fontSize: "14px",
  },
});
