/**
 * "#name" for menus, isolated from the text around it, so right-to-left
 * text (Arabic) keeps the # in front instead of moving it to the end. A
 * voice room has no # (it is not a text channel): only its name.
 */
export function channelLabel(name: string, voice = false) {
  return voice ? `⁨${name}⁩` : `⁨#${name}⁩`;
}
