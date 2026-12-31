/**
 * A colour a bot or a website gave, when it is a plain colour (`#RGB` to
 * `#RRGGBBAA`, `rgb(…)` or a name): it goes into a style, so nothing else may pass
 */
export function embedColour(colour?: string | null) {
  return colour &&
    /^(#[0-9a-f]{3,8}|[a-z]{3,24}|rgba?\([\d, ]+\))$/i.test(colour)
    ? colour
    : undefined;
}
