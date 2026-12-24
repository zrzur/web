import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The side view of split view (SplitSide.tsx) keeps its own list of page
 * routes. A page added to app.tsx must be added there too, or it opens as
 * Home in the side view; or be listed below as one that never opens there.
 */
const here = import.meta.dirname;
const routes = (file: string) =>
  new Set(
    [
      ...readFileSync(resolve(here, file), "utf8").matchAll(
        /<Route\s+path="([^"]+)"/g,
      ),
    ].map((m) => m[1]),
  );

/** Routes of app.tsx that are not pages for the side view */
const NOT_IN_SIDE = new Set([
  // outside the app shell
  "/invite/:code",
  "/badges",
  "/e/:path",
  "/t/:id",
  "/developers/docs/*",
  "/",
  // one-off flows, redirects and dialogs
  "/e/join/:code",
  "/gift/:code",
  "/pwa",
  "/dev",
  "/developers/*",
  "/admin/*",
  "/oauth2/*",
  "/voice-sign-in",
  "/connections/steam/return",
  "/connections/:service/return",
  "/discord-move/*",
  "/settings",
  "/settings/:page",
  "/invite-dialog/:code",
  "/bot/:code",
  "/b/:code",
  "/activities/:app",
]);

describe("split view side routes", () => {
  it("has every page route of the app, or says why not", () => {
    const side = routes("SplitSide.tsx");
    const missing = [...routes("../app.tsx")].filter(
      (path) => !side.has(path) && !NOT_IN_SIDE.has(path),
    );
    expect(missing).toEqual([]);
  });
});
