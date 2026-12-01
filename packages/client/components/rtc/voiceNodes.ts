/**
 * Which voice node a call is on, for the "Voice connected" card. Kept apart
 * from connectionStats.ts so the card (part of the app shell) does not carry
 * the statistics code, which loads with the details panel.
 */

/** Known voice node names and the city they are in */
const NODE_CITIES: Record<string, string> = {
  fra: "frankfurt",
  ams: "amsterdam",
  lon: "london",
  par: "paris",
  vie: "vienna",
  nyc: "new_york",
  sgp: "singapore",
  dxb: "dubai",
};

/** The city key of a node ("fra" → "frankfurt"), from the start of its name */
export function nodeCity(name: string | undefined): string | undefined {
  if (!name) return;
  const code = name.toLowerCase().match(/^[a-z]+/)?.[0];
  return code ? NODE_CITIES[code] : undefined;
}

/** The node a call joined, by the address it was given */
export function nodeForUrl<T extends { public_url: string }>(
  nodes: T[] | undefined,
  url: string | undefined,
): T | undefined {
  if (!nodes || !url) return;
  const host = (value: string) => {
    try {
      return new URL(value).host;
    } catch {
      return value;
    }
  };
  return nodes.find((node) => host(node.public_url) === host(url));
}
