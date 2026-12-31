import { For, Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";

import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "@revolt/app/menus/ContextMenu";
import { useInstance } from "@revolt/instance";
import { useVoice } from "@revolt/rtc";
import { canShareScreen } from "@revolt/rtc/screenShare";
import { Icon } from "@revolt/ui/icons/Icon";

import { type CardSize, cardSize, setCardSize } from "./callView";

/**
 * The floating card's menu: its three sizes; from "More" on the small card
 * also the camera and the shared screen, which it has no room for
 */
export default function CallCardMenu(props: { buttons?: boolean }) {
  const voice = useVoice();
  const { t } = useLingui();
  const { limits } = useInstance();

  const sizes = (): [CardSize, string][] => [
    ["small", t`Small card`],
    ["medium", t`Medium card`],
    ["large", t`Large card`],
  ];
  const ready = () => voice.state() === "CONNECTED";

  return (
    <ContextMenu>
      <Show when={props.buttons && limits().video && ready()}>
        <Show when={voice.videoPermission || voice.video()}>
          <ContextMenuButton
            icon={
              <Icon
                name={voice.video() ? "video-camera" : "video-camera-slash"}
                size={18}
              />
            }
            onClick={() => voice.toggleCamera()}
          >
            {voice.video() ? t`Stop camera` : t`Start camera`}
          </ContextMenuButton>
        </Show>
        <Show
          when={
            canShareScreen && (voice.videoPermission || voice.screenshare())
          }
        >
          <ContextMenuButton
            icon={<Icon name="monitor-arrow-up" size={18} />}
            onClick={() => voice.toggleScreenshare()}
          >
            {voice.screenshare() ? t`Stop sharing` : t`Share screen`}
          </ContextMenuButton>
        </Show>
        <ContextMenuDivider />
      </Show>
      <div role="group" aria-label={t`Card size`}>
        <For each={sizes()}>
          {([size, label]) => (
            <ContextMenuButton
              role="menuitemradio"
              aria-checked={cardSize() === size}
              selected={cardSize() === size}
              onClick={() => setCardSize(size)}
            >
              {label}
            </ContextMenuButton>
          )}
        </For>
      </div>
    </ContextMenu>
  );
}
