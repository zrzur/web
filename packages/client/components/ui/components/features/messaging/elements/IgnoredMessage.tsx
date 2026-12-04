import { Plural, Trans } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { iconSize } from "@revolt/ui/components/utils";

import { visibility_off as MdVisibilityOff } from "@revolt/ui/icons/legacy";

import { Ripple } from "../../../design";

/**
 * Base styles: the blocked row's look, as a button
 */
const Base = styled("button", {
  base: {
    position: "relative",

    display: "flex",
    alignItems: "center",

    gap: "var(--gap-s)",
    marginTop: "var(--gap-md)",
    borderRadius: "var(--borderRadius-md)",
    padding: "var(--gap-sm) var(--gap-xxl)",
    width: "100%",

    border: "none",
    background: "transparent",
    cursor: "pointer",
    font: "inherit",
    textAlign: "start",
    fontSize: "0.8em" /* TODO should be in typography */,
    color: "var(--md-sys-color-outline)",
    fill: "var(--md-sys-color-outline)",
  },
});

const Action = styled("span", {
  base: {
    color: "var(--md-sys-color-primary)",
    fontWeight: 600,
  },
});

interface Props {
  /**
   * Number of messages from people the reader ignores
   */
  count: number;

  /**
   * Whether they are shown now
   */
  shown: boolean;

  /**
   * Show or hide them
   */
  onToggle: () => void;
}

/**
 * Messages from someone the reader ignores, folded until asked for
 */
export function IgnoredMessage(props: Props) {
  return (
    <Base type="button" onClick={() => props.onToggle()}>
      <Ripple />
      <MdVisibilityOff {...iconSize(16)} />{" "}
      <Plural
        value={props.count}
        one="# ignored message"
        other="# ignored messages"
      />
      <Action>{props.shown ? <Trans>Hide</Trans> : <Trans>Show</Trans>}</Action>
    </Base>
  );
}
