import { css } from "styled-system/css";

import { initialsText, toInitials } from "@revolt/common/lib/initials";

export type Props = {
  /**
   * Input string
   */
  input: string;

  /**
   * Maximum length
   */
  maxLength?: number;
};

export { initialsText, toInitials };

/**
 * Initials component
 *
 * Takes some string and displays the first letter of each word.
 * The letters are drawn, not text: a control around them is named after the
 * whole name, and "St" is not a part of "Speed test" (WCAG 2.5.3).
 */
export function Initials(props: Props) {
  return (
    <span
      class={drawn}
      data-initials={initialsText(props.input, props.maxLength)}
    />
  );
}

const drawn = css({
  "&::before": { content: "attr(data-initials)" },
});
