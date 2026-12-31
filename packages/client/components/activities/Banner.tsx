/**
 * What runs in a room or chat, who is in it and the way in; and, before it,
 * why something did not work.
 */
import { For, Show, createEffect } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Button } from "@revolt/ui/components/design/Button";

import { joinRunning } from "./flow";
import { isChatPlace } from "./mayRun";
import {
  ActivitySign,
  Faces,
  Line,
  SmallButton,
  TestMark,
  signOf,
} from "./parts";
import { activityZone } from "./place";
import {
  busy,
  fetchRoom,
  isTest,
  problem,
  runningIn,
  session,
  setProblem,
} from "./store";
import type { RoomActivity } from "./types";
import { nameOf, problemText } from "./words";

/** The page of it can be opened here at all */
export const openableHere = (a: RoomActivity) =>
  a.kind === "watch" || !!activityZone();

export function ActivityBanner(props: { channel: string }) {
  const { t } = useLingui();
  const client = useClient();
  createEffect(() => void fetchRoom(props.channel));
  const channel = () => client().channels.get(props.channel);
  const mayJoin = () => {
    const ch = channel();
    return (
      !!ch &&
      (!isChatPlace(ch) ||
        ch.type !== "TextChannel" ||
        ch.havePermission("SendMessage"))
    );
  };
  // the one the person is in has the stage, not a line
  const others = () => {
    const s = session();
    return runningIn(props.channel).filter(
      (a) => !(s?.channel === props.channel && s.id === a._id),
    );
  };
  const wrong = () => {
    const p = problem();
    // while the person is in one, its stage says it
    return p?.channel === props.channel && session()?.channel !== props.channel
      ? p.what
      : undefined;
  };
  const full = (a: RoomActivity) =>
    !!a.app?.max_people && a.people.length >= a.app.max_people;

  return (
    <Show when={others().length || wrong()}>
      <Rows data-activity-banner={props.channel}>
        <Show when={wrong()}>
          {(what) => (
            <Row role="alert">
              <Wrong>{problemText(what())}</Wrong>
              <SmallButton
                icon="x"
                label={t`Close`}
                onPress={() => setProblem(undefined)}
              />
            </Row>
          )}
        </Show>
        <For each={others()}>
          {(a) => (
            <Row data-activity-running={a.kind}>
              <ActivitySign {...signOf(a)} size={20} />
              <Line look="name">{nameOf(a)}</Line>
              <Show when={a.app?.developer}>
                <Line look="quiet">
                  <Trans>by {a.app!.developer}</Trans>
                </Line>
              </Show>
              <Show when={isTest(a)}>
                <TestMark>
                  <Trans>In testing</Trans>
                </TestMark>
              </Show>
              <Show
                when={a.people.length}
                fallback={
                  <Line look="quiet">
                    <Trans>Nobody is in it now</Trans>
                  </Line>
                }
              >
                <Faces people={a.people} server={channel()?.serverId} />
              </Show>
              <Show when={mayJoin() && openableHere(a)}>
                <Button
                  size="sm"
                  variant="filled"
                  isDisabled={full(a) || !!busy()}
                  onPress={() => void joinRunning(props.channel, a)}
                  data-activity="join"
                >
                  <Show when={!full(a)} fallback={<Trans>Full</Trans>}>
                    <Trans>Join</Trans>
                  </Show>
                </Button>
              </Show>
            </Row>
          )}
        </For>
      </Rows>
    </Show>
  );
}

const Rows = styled("div", {
  base: {
    flexShrink: 0,
    alignSelf: "center",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    maxWidth: "100%",
    paddingBlock: "8px",
    paddingInline: "16px",
    zIndex: 1,
  },
});
const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    maxWidth: "100%",
    minHeight: "48px",
    paddingBlock: "8px",
    paddingInline: "16px",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
    fontSize: "14px",
    color: "var(--z-fg-primary)",
  },
});
const Wrong = styled("span", {
  base: { minWidth: 0, color: "var(--z-danger)" },
});
