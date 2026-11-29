import { Match, Show, Switch } from "solid-js";

import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { RollingCount } from "./RollingCount";

import { add as MdAdd } from "@revolt/ui/icons/legacy";

import { iconSize } from "../utils";

export type Props = {
  unread: boolean;
  count: number;
};

/**
 * Styles for the counter
 */
const UnreadCounter = styled("div", {
  base: {
    width: "10px",
    height: "10px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",

    fontSize: "10px",
    fontWeight: 600,
    "--roll-size": "10px",
    "--roll-line": "10px",

    color: "var(--z-on-mention-badge, #FFFFFF)",
    fill: "var(--z-on-mention-badge, #FFFFFF)",
  },
});

const pop = css({
  transformBox: "fill-box",
  transformOrigin: "center",
  animation: "zBadgePop 260ms cubic-bezier(0.3, 1.45, 0.55, 1) both",
  _motionReduce: { animation: "none" },
});

/**
 * Unreads count SVG graphic
 */
function UnreadsGraphic(props: Props) {
  return (
    <Switch>
      <Match when={props.count > 0}>
        {/* the badge pops in; a new count rolls into place */}
        <g class={pop}>
          <circle cx="27" cy="5" r="5" fill="var(--z-mention-badge, #C2337A)" />
          <foreignObject x="22" y="0" width="10" height="10">
            <UnreadCounter>
              <Show
                when={props.count < 10}
                fallback={<MdAdd {...iconSize(10)} />}
              >
                <RollingCount value={props.count} />
              </Show>
            </UnreadCounter>
          </foreignObject>
        </g>
      </Match>
      <Match when={props.unread}>
        <circle cx="27" cy="5" r="5" fill="var(--z-unread, #F7F8FC)" />
      </Match>
    </Switch>
  );
}

/**
 * Standalone unreads count element
 */
export function Unreads(props: Props & { size: string }) {
  return (
    <svg viewBox="22 0 10 10" height={props.size}>
      <UnreadsGraphic {...props} />
    </svg>
  );
}

Unreads.Graphic = UnreadsGraphic;
