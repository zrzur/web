/**
 * Screen layout (proposal 0038): the window in parts on top of each other,
 * for a screen turned on its side or any tall window. Off unless the person
 * turns it on. Pure logic here; the store (ScreenLayout.ts) keeps it on this
 * device, the parts are drawn by src/interface/screenLayout.
 */

/** When the parts are used: never, always, or while the window is tall */
/**
 * Off, or on: the parts follow the window by themselves, drawn while it is
 * tall (a screen on its side) and gone while it is wide (Maher, 2026-12-13:
 * "Always" kept a wide window in parts with no clear way out)
 */
export type ScreenLayoutMode = "off" | "auto";

/**
 * What one part shows:
 * - `here`: the place you are (the page links and the sidebar lead to); always one
 * - `place`: a place of its own, kept there (a channel of any server, a
 *   conversation, a voice room, Friends…); links inside it stay inside it
 * - `channels`: the channel list of the server you are in
 * - `members`: who is in the channel you are in
 * - `call`: the call you are in: who speaks, who is muted, your own controls
 *   (the overlay's voice widget, for a screen beside the game)
 */
export type PartKind = "here" | "place" | "channels" | "members" | "call";

/** Every kind, in the order the menu offers them */
export const PART_KINDS: PartKind[] = [
  "here",
  "place",
  "channels",
  "members",
  "call",
];

/** How large the parts draw their text and pictures */
export type TextSize = "normal" | "large" | "larger";

/** The zoom of each text size */
export const TEXT_ZOOM: Record<TextSize, number> = {
  normal: 1,
  large: 1.12,
  larger: 1.25,
};

export type Part = {
  id: string;
  kind: PartKind;
  /** the address a `place` part shows */
  path?: string;
  /** share of the height, any positive number (the parts are weighed together) */
  size: number;
  /** folded to its title bar */
  folded?: boolean;
};

/** A setup the person saved: parts and text size, under a name of theirs */
export type Setup = {
  id: string;
  name: string;
  parts: Part[];
  text?: TextSize;
};

export type ScreenLayoutState = {
  mode: ScreenLayoutMode;
  parts: Part[];
  /** larger text in the parts, to read from further away (normal if unset) */
  text?: TextSize;
  /** saved setups ("Stream", "Moderation"), proposal 0040 */
  setups?: Setup[];
};

/** Most setups kept, and the longest name */
export const MAX_SETUPS = 6;
export const MAX_SETUP_NAME = 32;

/** Fewest and most parts */
export const MIN_PARTS = 2;
export const MAX_PARTS = 4;
/** Smallest share a part keeps while dragged (of 100) */
export const MIN_SIZE = 6;

/** A window this tall and this much taller than wide counts as tall */
export const TALL_QUERY = "(min-height: 900px) and (max-aspect-ratio: 5/6)";

/** The ready arrangements */
export type PresetId = "chat" | "rooms" | "call" | "stream";

let counter = 0;
/** A new id for a part (unique enough on one device) */
export const partId = () =>
  `p${Date.now().toString(36)}${(counter++).toString(36)}`;

const make = (kind: PartKind, size: number, path?: string): Part => ({
  id: partId(),
  kind,
  size,
  ...(path ? { path } : {}),
});

/**
 * The ready arrangements: the channel list over where you are and who is
 * there; where you are with a second place under it; a call in the middle
 * with its people above and the server's chat below; for streaming beside
 * the game, the call on top (who speaks), the chat under it and the channel
 * list at the bottom
 */
export function preset(id: PresetId, second?: string): Part[] {
  switch (id) {
    case "rooms":
      return [make("here", 46), make("place", 38, second), make("members", 16)];
    case "call":
      return [make("members", 18), make("here", 50), make("place", 32, second)];
    case "stream":
      return [make("call", 22), make("here", 56), make("channels", 22)];
    case "chat":
    default:
      return [make("channels", 24), make("here", 52), make("members", 24)];
  }
}

export const defaultScreenLayout = (): ScreenLayoutState => ({
  mode: "off",
  parts: preset("chat"),
});

/** Only places inside the app: a path starting with one slash */
const cleanPath = (path: unknown) =>
  typeof path === "string" &&
  /^\/(?!\/)[\w\-/.~%:@]*$/.test(path) &&
  path.length < 300
    ? path
    : undefined;

/**
 * Whatever was saved, as a layout that works: known kinds, two to four
 * parts, exactly one `here`, sizes positive
 */
export function cleanScreenLayout(input: unknown): ScreenLayoutState {
  const raw = (input ?? {}) as Partial<ScreenLayoutState>;
  const mode: ScreenLayoutMode =
    // "tall" (the old "Always") is on and follows the window now
    (raw.mode as string) === "tall" || raw.mode === "auto" ? "auto" : "off";
  const kinds = PART_KINDS;
  const text: TextSize | undefined =
    raw.text === "large" || raw.text === "larger" ? raw.text : undefined;
  let parts: Part[] = (Array.isArray(raw.parts) ? raw.parts : [])
    .filter(
      (part): part is Part =>
        !!part && typeof part === "object" && kinds.includes(part.kind),
    )
    .slice(0, MAX_PARTS)
    .map((part) => ({
      id: typeof part.id === "string" && part.id ? part.id : partId(),
      kind: part.kind,
      size:
        typeof part.size === "number" && part.size > 0 && part.size < 10000
          ? part.size
          : 30,
      ...(part.kind === "place" && cleanPath(part.path)
        ? { path: cleanPath(part.path) }
        : {}),
      ...(part.folded ? { folded: true } : {}),
    }));
  // one `here`, the first kept
  let seen = false;
  parts = parts.filter((part) =>
    part.kind === "here" ? (seen ? false : (seen = true)) : true,
  );
  if (!seen) parts.unshift(make("here", 50));
  parts = parts.slice(0, MAX_PARTS);
  if (!parts.some((part) => part.kind === "here")) parts[0] = make("here", 50);
  if (parts.length < MIN_PARTS)
    return { mode, parts: preset("chat"), ...(text ? { text } : {}) };
  // ids unique
  const ids = new Set<string>();
  parts = parts.map((part) =>
    ids.has(part.id) ? { ...part, id: partId() } : (ids.add(part.id), part),
  );
  const setups = cleanSetups(raw.setups);
  return {
    mode,
    parts,
    ...(text ? { text } : {}),
    ...(setups.length ? { setups } : {}),
  };
}

/** Saved setups that work: a name, parts that work, at most six */
function cleanSetups(input: unknown): Setup[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const setups: Setup[] = [];
  for (const raw of input as Partial<Setup>[]) {
    if (!raw || typeof raw !== "object") continue;
    const name =
      typeof raw.name === "string"
        ? raw.name.trim().slice(0, MAX_SETUP_NAME)
        : "";
    if (!name || !Array.isArray(raw.parts)) continue;
    const id =
      typeof raw.id === "string" && raw.id && !seen.has(raw.id)
        ? raw.id
        : partId();
    seen.add(id);
    const clean = cleanScreenLayout({ parts: raw.parts, text: raw.text });
    setups.push({
      id,
      name,
      parts: clean.parts,
      ...(clean.text ? { text: clean.text } : {}),
    });
    if (setups.length >= MAX_SETUPS) break;
  }
  return setups;
}

/**
 * Save the parts and text size as a setup. The same name (case ignored)
 * replaces that setup; with six already, nothing is saved.
 */
export function saveSetup(
  state: ScreenLayoutState,
  name: string,
): ScreenLayoutState {
  const clean = name.trim().slice(0, MAX_SETUP_NAME);
  if (!clean) return state;
  const setups = state.setups ?? [];
  const same = setups.find(
    (setup) => setup.name.toLowerCase() === clean.toLowerCase(),
  );
  const setup: Setup = {
    id: same?.id ?? partId(),
    name: clean,
    parts: state.parts.map((part) => ({ ...part })),
    ...(state.text ? { text: state.text } : {}),
  };
  if (same)
    return {
      ...state,
      setups: setups.map((entry) => (entry.id === same.id ? setup : entry)),
    };
  if (setups.length >= MAX_SETUPS) return state;
  return { ...state, setups: [...setups, setup] };
}

/** Use a saved setup: its parts (new ids) and its text size */
export function applySetup(
  state: ScreenLayoutState,
  id: string,
): ScreenLayoutState {
  const setup = state.setups?.find((entry) => entry.id === id);
  if (!setup) return state;
  const { text: _text, ...rest } = state;
  return {
    ...rest,
    parts: setup.parts.map((part) => ({ ...part, id: partId() })),
    ...(setup.text ? { text: setup.text } : {}),
  };
}

/** Forget a saved setup */
export function removeSetup(
  state: ScreenLayoutState,
  id: string,
): ScreenLayoutState {
  const setups = (state.setups ?? []).filter((entry) => entry.id !== id);
  const { setups: _old, ...rest } = state;
  return setups.length ? { ...rest, setups } : rest;
}

/** Whether the parts are drawn now */
export const layoutActive = (mode: ScreenLayoutMode, tallWindow: boolean) =>
  mode === "auto" && tallWindow;

/** Change one part (its kind, place, size or fold) */
export function updatePart(
  parts: Part[],
  id: string,
  change: Partial<Omit<Part, "id">>,
): Part[] {
  return parts.map((part) => {
    if (part.id !== id) return part;
    const next = { ...part, ...change };
    if (next.kind !== "place") delete next.path;
    return next;
  });
}

/**
 * Show something else in a part. Making a part `here` makes the part that
 * was `here` show what this one showed (there is always exactly one).
 */
export function setKind(
  parts: Part[],
  id: string,
  kind: PartKind,
  path?: string,
): Part[] {
  const target = parts.find((part) => part.id === id);
  if (!target) return parts;
  if (kind === "here" && target.kind !== "here") {
    return parts.map((part) => {
      if (part.id === id) {
        const { path: _path, ...rest } = part;
        return { ...rest, kind: "here" };
      }
      if (part.kind === "here")
        return {
          ...part,
          kind: target.kind,
          ...(target.path ? { path: target.path } : {}),
        };
      return part;
    });
  }
  if (target.kind === "here" && kind !== "here") {
    // the place you are moves to the next part: it never disappears
    const other = parts.find((part) => part.id !== id)!;
    return parts.map((part) => {
      if (part.id === id)
        return { ...part, kind, ...(kind === "place" && path ? { path } : {}) };
      if (part.id === other.id) {
        const { path: _path, ...rest } = part;
        return { ...rest, kind: "here" };
      }
      return part;
    });
  }
  return updatePart(parts, id, { kind, ...(kind === "place" ? { path } : {}) });
}

/** Split a part in two: the new half under it shows `kind` */
export function splitPart(
  parts: Part[],
  id: string,
  kind: PartKind = "members",
  path?: string,
): Part[] {
  if (parts.length >= MAX_PARTS) return parts;
  const at = parts.findIndex((part) => part.id === id);
  if (at < 0) return parts;
  const half = parts[at].size / 2;
  const next = [...parts];
  next[at] = { ...parts[at], size: half, folded: false };
  next.splice(at + 1, 0, make(kind === "here" ? "members" : kind, half, path));
  return next;
}

/** Remove a part; its height goes to the one before it. Never the place you are. */
export function removePart(parts: Part[], id: string): Part[] {
  if (parts.length <= MIN_PARTS) return parts;
  const at = parts.findIndex((part) => part.id === id);
  if (at < 0 || parts[at].kind === "here") return parts;
  const next = parts.filter((part) => part.id !== id);
  const heir = Math.max(0, at - 1);
  next[heir] = { ...next[heir], size: next[heir].size + parts[at].size };
  return next;
}

/** Move a part one place up (-1) or down (1) */
export function movePart(parts: Part[], id: string, by: -1 | 1): Part[] {
  const at = parts.findIndex((part) => part.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= parts.length) return parts;
  const next = [...parts];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/**
 * Drag the line under part `index`: `delta` is a share of the whole height
 * (of 100). Both neighbours keep at least MIN_SIZE.
 */
export function resizeAt(parts: Part[], index: number, delta: number): Part[] {
  if (index < 0 || index >= parts.length - 1) return parts;
  const total = parts.reduce((sum, part) => sum + part.size, 0) || 1;
  const scale = total / 100;
  const a = parts[index].size;
  const b = parts[index + 1].size;
  const least = MIN_SIZE * scale;
  const nextA = Math.max(least, Math.min(a + b - least, a + delta * scale));
  const next = [...parts];
  next[index] = { ...parts[index], size: nextA, folded: false };
  next[index + 1] = { ...parts[index + 1], size: a + b - nextA, folded: false };
  return next;
}

/**
 * Split view on a tall window (proposal 0040): the side tab shows in the
 * first `place` part. With none, the part where you are is split and the
 * new half under it shows the side tab; with four parts already, the last
 * part that is not where you are shows it instead.
 */
export function withSidePart(parts: Part[], path: string): Part[] {
  if (parts.some((part) => part.kind === "place")) return parts;
  const here = parts.find((part) => part.kind === "here");
  if (parts.length < MAX_PARTS && here)
    return splitPart(parts, here.id, "place", path);
  const last = [...parts].reverse().find((part) => part.kind !== "here");
  return last ? setKind(parts, last.id, "place", path) : parts;
}

/** The part that shows the split view's side tab: the first `place` part */
export const sidePartId = (parts: Part[]) =>
  parts.find((part) => part.kind === "place")?.id;
