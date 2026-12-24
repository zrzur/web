import { Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Client } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useNavigate } from "@revolt/routing";
import { Icon } from "@revolt/ui/icons/Icon";

import { Choice } from "../../../components/modal/lib/ServerFlowParts";
import { importAvailability } from "../../../components/modal/lib/serverImport";

import { moveAvailability } from "./availability";

/**
 * "Move from Discord" in the create-server card: one row that closes the
 * card and opens the page. Nothing at all where the server has no move.
 */
export function MoveFromDiscordRow(props: {
  client: Client;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  return (
    <Show when={moveAvailability(props.client).open}>
      <Place data-with-copy={importAvailability(props.client).open}>
        <Choice
          type="button"
          data-flow-row
          data-flow-choice="discord-move"
          onClick={() => {
            navigate("/discord-move");
            props.onClose();
          }}
        >
          <MoveArt />
          <span>
            <Trans>Move from Discord</Trans>
          </span>
          <Icon name="caret-right" size={16} />
        </Choice>
      </Place>
    </Show>
  );
}

/** A moving box with an arrow out of it, in the look of the other rows */
function MoveArt() {
  const light = "var(--z-fg-primary, #F0F1F8)";
  const accent = "var(--z-accent-fill, #E0195F)";
  return (
    <svg
      width={32}
      height={32}
      viewBox="0 0 32 32"
      aria-hidden="true"
      style={{ "flex-shrink": 0 }}
    >
      <rect x="5" y="12.5" width="15" height="13" rx="3" fill={light} />
      <rect x="4" y="8.5" width="17" height="5" rx="2.2" fill={accent} />
      <path
        d="M21.6 17.8h3.1l-1.1-1.1a1.25 1.25 0 0 1 1.8-1.8l3.3 3.3c.5.5.5 1.3 0 1.8l-3.3 3.3a1.25 1.25 0 0 1-1.8-1.8l1.1-1.1h-3.1a1.3 1.3 0 0 1 0-2.6Z"
        fill={accent}
      />
    </svg>
  );
}

/** 16 px under the ready-made rows; 8 px over "Copy a server setup" */
const Place = styled("div", {
  base: {
    display: "grid",
    marginBlockStart: "16px",
    "&[data-with-copy=true]": { marginBlockEnd: "-8px" },
  },
});
