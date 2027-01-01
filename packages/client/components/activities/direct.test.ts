import { expect, it } from "vitest";

import { stopsDirectConnections } from "./direct";

const KIT = "AppleWebKit/537.36 (KHTML, like Gecko)";

it.each([
  [`Mozilla/5.0 (Windows NT 10.0) ${KIT} Chrome/152.0.0.0 Safari/537.36`, true],
  [`Mozilla/5.0 (X11) ${KIT} Chrome/159.0.0.0 Safari/537.36 Edg/159.0`, true],
  [
    `Mozilla/5.0 (Windows NT 10.0) ${KIT} Chrome/151.0.0.0 Safari/537.36`,
    false,
  ],
  ["Mozilla/5.0 (X11; rv:150.0) Gecko/20100101 Firefox/150.0", false],
  [
    "Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/20.0 Safari/605.1.15",
    false,
  ],
  [
    "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 CriOS/159.0 Mobile Safari/604.1",
    false,
  ],
])("%s: %s", (agent, stops) => {
  expect(stopsDirectConnections(agent)).toBe(stops);
});
