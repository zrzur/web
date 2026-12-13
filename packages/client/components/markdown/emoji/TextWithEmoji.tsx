import { JSX } from "solid-js";

import { CustomEmoji, RE_ANY_EMOJI, UnicodeEmoji } from ".";

/**
 * Convert any arbitrary text to rich text with emoji
 *
 * The text is a name, a status or a preview someone wrote: it reads in its
 * own direction (`<bdi>`), so an Arabic channel name in the English app (or
 * an English one in Arabic) cannot pull a separator, a count or a pin next
 * to it onto the wrong side.
 */
export function TextWithEmoji(props: { content?: string }) {
  /**
   * Render the actual content
   * @param content Content
   * @returns Elements
   */
  function render(content?: string) {
    if (!content) return null;

    const components: JSX.Element[] = [];

    let lastIndex = 0;

    /**
     * Push content up to given index
     * @param index Index
     */
    function pushToIndex(index: number) {
      if (lastIndex === index) return;
      components.push(<>{content!.slice(lastIndex, index)}</>);
    }

    RE_ANY_EMOJI.lastIndex = 0;
    let match = RE_ANY_EMOJI.exec(content);
    while (match) {
      pushToIndex(match.index);
      lastIndex = match.index + match[0].length;

      components.push(
        match[0].length === 28 ? (
          <CustomEmoji id={match[1]} />
        ) : (
          <UnicodeEmoji emoji={match[0]} />
        ),
      );

      match = RE_ANY_EMOJI.exec(content);
    }

    pushToIndex(content.length);

    return components;
  }

  return <bdi>{render(props.content)}</bdi>;
}
