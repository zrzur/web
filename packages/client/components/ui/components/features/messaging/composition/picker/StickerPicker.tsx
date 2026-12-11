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
  Switch,
  createResource,
  createSignal,
  useContext,
} from "solid-js";

import {
  type Sticker,
  matchStickers,
  stickerUrl,
  stickersOf,
} from "../../stickers/stickerStore";

import { CompositionMediaPickerContext } from "./CompositionMediaPicker";

/**
 * The stickers of the channel's server, searchable by name or emoji.
 * Choosing one sends it at once.
 */
export function StickerPicker(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const { isMobile } = useDevice();
  const { onSticker } = useContext(CompositionMediaPickerContext);

  const entry = () => stickersOf(client(), props.server);
  const [loaded] = createResource(entry, (list) => list.load());
  const [filter, setFilter] = createSignal("");
  const shown = () => matchStickers([...entry().stickers.values()], filter());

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
          <Match when={!entry().stickers.size}>
            <div class="z-picker-state" role="status" data-stickers-none>
              <div class="z-picker-state-icon">
                <Icon name="image" size={30} />
              </div>
              <strong>
                <Trans>This server has no stickers yet</Trans>
              </strong>
              <div class="z-picker-state-body">
                <Trans>
                  People who manage the server can add them in its settings.
                </Trans>
              </div>
            </div>
          </Match>
          <Match when={!shown().length}>
            <div class="z-picker-state" role="status">
              <div class="z-picker-state-icon">
                <Icon name="magnifying-glass" size={30} />
              </div>
              <strong>
                <Trans>No stickers found</Trans>
              </strong>
            </div>
          </Match>
          <Match when={shown().length}>
            <div class="z-sticker-grid">
              <For each={shown()}>
                {(sticker) => (
                  <StickerTile
                    sticker={sticker}
                    onSelect={() => onSticker?.(sticker._id)}
                  />
                )}
              </For>
            </div>
          </Match>
        </Switch>
      </div>
    </section>
  );
}

/**
 * The still preview shows at once; a moving sticker plays while hovered or
 * focused, unless motion is turned down or data is being saved
 */
function StickerTile(props: { sticker: Sticker; onSelect: () => void }) {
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
