import { Trans, useLingui } from "@lingui/solid/macro";
import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { saveData } from "@revolt/common/lib/saveData";
import { useInstance } from "@revolt/instance";
import { Icon } from "@revolt/ui/icons/Icon";
import type { Server } from "@zrzur/sdk/solid";
import {
  For,
  Match,
  Show,
  Switch,
  createResource,
  createSignal,
  onCleanup,
  useContext,
} from "solid-js";

import {
  type StickerLike,
  deleteOwnSticker,
  matchStickers,
  ownStickers,
  stickerUrl,
  stickersOf,
} from "../../stickers/stickerStore";

import { CompositionMediaPickerContext } from "./CompositionMediaPicker";

/**
 * Your own stickers (owner, 2026-12-12), then the stickers of the channel's
 * server when there is one, searchable by name or emoji. Choosing one sends
 * it at once.
 */
export function StickerPicker(props: { server?: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const { isMobile } = useDevice();
  const { onSticker } = useContext(CompositionMediaPickerContext);

  const mine = () => ownStickers(client());
  const theirs = () =>
    props.server ? stickersOf(client(), props.server) : undefined;
  const [loaded] = createResource(
    () => [mine(), theirs()] as const,
    ([own, server]) => Promise.all([own.load(), server?.load()]),
  );
  const [filter, setFilter] = createSignal("");
  const shownMine = () =>
    matchStickers([...mine().stickers.values()], filter());
  const shownServer = () =>
    matchStickers([...(theirs()?.stickers.values() ?? [])], filter());
  const none = () => !mine().stickers.size && !(theirs()?.stickers.size ?? 0);

  return (
    <section class="z-sticker-picker" aria-label={t`Stickers`}>
      <div class="z-picker-search">
        <Icon name="magnifying-glass" size={18} />
        <input
          type="search"
          aria-label={t`Search stickers`}
          placeholder={t`Search stickers`}
          autocomplete="off"
          spellcheck={false}
          autofocus={!isMobile}
          value={filter()}
          onInput={(event) => setFilter(event.currentTarget.value)}
        />
      </div>
      <div class="z-picker-scroll" aria-busy={loaded.loading}>
        <Switch>
          <Match when={loaded.loading}>
            <div class="z-sticker-grid" role="status" aria-label={t`Loading`}>
              <For each={[0, 1, 2, 3, 4, 5, 6, 7]}>
                {() => <div class="z-gif-skeleton z-sticker-skeleton" />}
              </For>
            </div>
          </Match>
          <Match when={loaded.error}>
            <div class="z-picker-state" role="status">
              <div class="z-picker-state-icon">
                <Icon name="arrow-clockwise" size={30} />
              </div>
              <strong>
                <Trans>Couldn't load stickers</Trans>
              </strong>
            </div>
          </Match>
          <Match when={none()}>
            <div class="z-picker-state" role="status" data-stickers-none>
              <div class="z-picker-state-icon">
                <Icon name="sticker" size={30} />
              </div>
              <strong>
                <Trans>No stickers yet</Trans>
              </strong>
              <div class="z-picker-state-body">
                <Trans>
                  Save a sticker you like from a chat, or add your own in
                  Settings → Profile → My stickers.
                </Trans>
              </div>
            </div>
          </Match>
          <Match when={!shownMine().length && !shownServer().length}>
            <div class="z-picker-state" role="status">
              <div class="z-picker-state-icon">
                <Icon name="magnifying-glass" size={30} />
              </div>
              <strong>
                <Trans>No stickers found</Trans>
              </strong>
            </div>
          </Match>
          <Match when={true}>
            <Show when={shownMine().length}>
              <h3 class="z-sticker-section" data-stickers-own>
                <Trans>Your stickers</Trans>
              </h3>
              <StickerGrid
                stickers={shownMine()}
                onSelect={(id) => onSticker?.(id)}
                onRemove={async (id) => {
                  await deleteOwnSticker(client(), id);
                  mine().stickers.delete(id);
                }}
              />
            </Show>
            <Show when={shownServer().length}>
              <h3 class="z-sticker-section">{props.server?.name}</h3>
              <StickerGrid
                stickers={shownServer()}
                onSelect={(id) => onSticker?.(id)}
              />
            </Show>
          </Match>
        </Switch>
      </div>
    </section>
  );
}

function StickerGrid(props: {
  stickers: StickerLike[];
  onSelect: (id: string) => void;
  /** Your own stickers: each has a remove button */
  onRemove?: (id: string) => Promise<void>;
}) {
  return (
    <div class="z-sticker-grid">
      <For each={props.stickers}>
        {(sticker) => (
          <div class="z-sticker-cell">
            <StickerTile
              sticker={sticker}
              onSelect={() => props.onSelect(sticker._id)}
            />
            <Show when={props.onRemove}>
              <RemoveSticker
                sticker={sticker}
                onRemove={() => props.onRemove!(sticker._id)}
              />
            </Show>
          </div>
        )}
      </For>
    </div>
  );
}

/**
 * Remove one of your stickers: the first press asks (the button turns red
 * and says so), the second, within four seconds, removes it
 */
function RemoveSticker(props: {
  sticker: StickerLike;
  onRemove: () => Promise<void>;
}) {
  const { t } = useLingui();
  const [state, setState] = createSignal<
    "idle" | "confirm" | "busy" | "failed"
  >("idle");
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));
  const label = () =>
    state() === "confirm"
      ? t`Press again to remove`
      : state() === "failed"
        ? t`Couldn't remove this sticker.`
        : t`Remove ${props.sticker.name}`;
  async function press(event: MouseEvent) {
    event.stopPropagation();
    clearTimeout(timer);
    if (state() === "busy") return;
    if (state() !== "confirm") {
      setState("confirm");
      timer = setTimeout(() => setState("idle"), 4000);
      return;
    }
    setState("busy");
    try {
      await props.onRemove();
    } catch {
      setState("failed");
      timer = setTimeout(() => setState("idle"), 4000);
    }
  }
  return (
    <button
      type="button"
      class="z-sticker-remove"
      data-state={state()}
      data-remove-own-sticker={props.sticker._id}
      aria-label={label()}
      title={label()}
      onClick={press}
    >
      <Icon name="trash" size={16} />
    </button>
  );
}

/**
 * The still preview shows at once; a moving sticker plays while hovered or
 * focused, unless motion is turned down or data is being saved
 */
function StickerTile(props: { sticker: StickerLike; onSelect: () => void }) {
  const instance = useInstance();
  const [active, setActive] = createSignal(false);
  const reduceMotion = !!window.matchMedia?.("(prefers-reduced-motion: reduce)")
    .matches;
  const src = () =>
    stickerUrl(
      instance.mediaUrl,
      props.sticker._id,
      props.sticker.animated && active() && !reduceMotion && !saveData()
        ? "full"
        : "still",
    );
  return (
    <button
      type="button"
      class="z-sticker-tile"
      aria-label={props.sticker.name}
      title={props.sticker.name}
      data-sticker={props.sticker._id}
      onClick={() => props.onSelect()}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
    >
      <img src={src()} alt="" loading="lazy" decoding="async" />
    </button>
  );
}
