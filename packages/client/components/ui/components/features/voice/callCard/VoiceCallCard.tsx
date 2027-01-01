import {
  JSX,
  Show,
  createContext,
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  untrack,
  useContext,
} from "solid-js";

import { createResizeObserver } from "@solid-primitives/resize-observer";
import { Channel } from "@zrzur/sdk/solid";

import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { SlideState } from "@revolt/ui/components/navigation/SlideDrawer";
import { lazyRetry } from "@revolt/ui/components/utils/lazyRetry";

// The card itself (placing, dragging, the call views) loads the first time
// it is needed: kept out of the files the app installs up front
// (scripts/precacheShell.mjs). A file that does not arrive is asked for
// again once; the call goes on without the card if it still fails.
const VoiceCallCardFloat = lazyRetry(
  () => import("./VoiceCallCardFloat"),
  () => null,
);

export type Info = {
  channel: Channel;
  pos: DOMRect;
  parentRect: DOMRect;
  drawer?: SlideState;
  /** voice channel page: the call fills the whole channel view */
  stage?: boolean;
  /**
   * direct message or group: the call is shown in the page itself (above
   * the conversation, dmCall/DmCallGate.tsx), so the floating card hides
   */
  inline?: boolean;
};

const callCardContext = createContext<(info?: Info) => void>();

/** Voice call card context */
export function VoiceCallCardContext(props: { children: JSX.Element }) {
  const voice = useVoice();
  const [info, setInfo] = createSignal<Info>();

  return (
    <callCardContext.Provider value={setInfo}>
      {props.children}
      {/* nothing to place until a channel page marks a spot or a call starts */}
      <Show when={info() || voice.channel()}>
        <VoiceCallCardFloat info={info} />
      </Show>
    </callCardContext.Provider>
  );
}

/**
 * The part of the tall arrangement that shows the call (Screen share,
 * screenLayout/panes.tsx). While there is one, the call is there, and no
 * page takes it away: there is only one call to place.
 */
const [partStage, setPartStage] = createSignal<symbol>();

/** 'Marker' to send position information for mounting the floating call card */
export function VoiceChannelCallCardMount(props: {
  channel: Channel;
  stage?: boolean;
  /** a part of the tall arrangement: goes before any page */
  part?: boolean;
}) {
  const voice = useVoice();
  const state = useState();
  const setInfo = useContext(callCardContext)!;
  let ref: HTMLDivElement | undefined;
  const own = Symbol();
  const mine = () => (props.part ? partStage() === own : !partStage());
  if (untrack(() => props.part)) {
    setPartStage(own);
    onCleanup(() => setPartStage((now) => (now === own ? undefined : now)));
  }

  function updateInfo() {
    if (!mine()) return;
    const vc = voice.channel();
    const parentRect = ref!.parentElement!.getBoundingClientRect();
    // the page is not laid out yet: a call put there stood in a corner, its
    // buttons one under another, until the page had its size
    if (!parentRect.width || !parentRect.height) return;
    setInfo(
      !vc || vc.id === props.channel.id
        ? {
            channel: props.channel,
            pos: ref!.getBoundingClientRect(),
            parentRect,
            drawer: state.appDrawer()?.state,
            stage: props.stage,
          }
        : undefined,
    );
  }

  createEffect(updateInfo);

  onMount(() => {
    const target = ref?.parentElement;
    if (!target) return;

    createResizeObserver(target, updateInfo);
  });
  onCleanup(() => {
    if (untrack(mine)) setInfo();
  });

  return <div ref={ref!} />;
}

/**
 * Marks that the call of this conversation is shown in the page itself
 * (direct messages and groups): the floating card shows nothing meanwhile
 */
export function InlineCallMark(props: { channel: Channel }) {
  const setInfo = useContext(callCardContext);

  createEffect(() => {
    if (partStage()) return;
    setInfo?.({
      channel: props.channel,
      pos: new DOMRect(),
      parentRect: new DOMRect(),
      inline: true,
    });
  });
  onCleanup(() => {
    if (!untrack(partStage)) setInfo?.();
  });

  return null;
}
