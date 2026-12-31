import { type JSX } from "solid-js";

import { useLingui } from "@lingui/solid/macro";

import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "@revolt/app/menus/ContextMenu";
import { useModals } from "@revolt/modal";
import { useVoice } from "@revolt/rtc";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  hideOwnCamera,
  hideWithoutVideo,
  setHideOwnCamera,
  setHideWithoutVideo,
} from "./callView";

/**
 * The call's "More": the grid, your own camera, people without video, and
 * the voice settings
 */
export default function CallMoreMenu() {
  const voice = useVoice();
  const { t } = useLingui();
  const { openModal } = useModals();

  return (
    <ContextMenu>
      <Choice
        on={!voice.focusId()}
        change={() => {
          const track = voice.focusTrack();
          if (track) voice.toggleFocus(track);
        }}
      >
        {t`Grid view`}
      </Choice>
      <Choice
        on={!hideOwnCamera()}
        change={() => setHideOwnCamera(!hideOwnCamera())}
      >
        {t`Show my own camera`}
      </Choice>
      <Choice
        on={!hideWithoutVideo()}
        change={() => setHideWithoutVideo(!hideWithoutVideo())}
      >
        {t`Show people without video`}
      </Choice>
      <ContextMenuDivider />
      <ContextMenuButton
        icon={<Icon name="sliders-horizontal" size={18} />}
        onClick={() =>
          openModal({
            type: "settings",
            config: "user",
            context: { page: "voice" },
          })
        }
      >
        {t`Voice settings`}
      </ContextMenuButton>
    </ContextMenu>
  );
}

/** A row that is on or off: the menu stays open */
function Choice(props: {
  on: boolean;
  change: () => void;
  children: JSX.Element;
}) {
  return (
    <ContextMenuButton
      role="menuitemcheckbox"
      aria-checked={props.on}
      actionIcon={props.on ? <Icon name="check" size={16} /> : undefined}
      onClick={(event: MouseEvent) => {
        event.stopImmediatePropagation();
        props.change();
      }}
    >
      {props.children}
    </ContextMenuButton>
  );
}
