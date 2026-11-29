/**
 * The colour a role's name glows in: the role colour, or the first colour
 * of a role gradient (its letters are clipped to the gradient, so this only
 * reaches the effect drawn round them)
 */
export function roleInk(colour: string) {
  if (!colour.includes("gradient")) return colour;
  return (
    colour.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/i)?.[0] ??
    undefined
  );
}
