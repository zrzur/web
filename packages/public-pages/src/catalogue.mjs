/**
 * The built-in designs, for sitemaps and page titles. A hand-kept copy of
 * the ids in the client (userStyleExtras.ts, designs/Looks.tsx), checked by
 * og.test.mjs: when a built-in design is added or renamed in the client,
 * change it here too.
 */
export const BUILT_IN = {
  look: [
    "night-glow",
    "golden-hour",
    "deep-sea",
    "fresh-mint",
    "blossom",
    "ember",
    "arcade",
    "storm",
    "cosmos",
    "studio",
    "victory",
    "winter",
  ],
  // Zrzur's own decorations and nameplates left the app on 2026-11-26
  // (they are community designs now), so no built-in page lists them.
  decoration: [],
  nameplate: [],
  colours: [
    "Sunset",
    "Ocean",
    "Grape",
    "Mint",
    "Midnight",
    "Cherry",
    "Gold",
    "Aurora",
    "Rose",
    "Forest",
    "Neon",
    "Candy",
  ],
};

export const isBuiltIn = (kind, id) => !!BUILT_IN[kind]?.includes(id);

/** Every built-in design's address (look-night-glow, …) */
export const builtInSlugs = () =>
  Object.entries(BUILT_IN).flatMap(([kind, ids]) =>
    ids.map((id) => `${kind}-${id}`),
  );
