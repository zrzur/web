/**
 * Screen layout (proposal 0038): the window in parts, in rows from top to
 * bottom with up to four beside each other, for a screen turned on its side
 * or any tall window. Off unless the person turns it on. Pure logic here
 * (the rows themselves: screenGrid.ts); the store (ScreenLayout.ts) keeps it
 * on this device, the parts are drawn by src/interface/screenLayout.
 *
 * The same rules as the desktop app (ui/settings/screen_layout.rs), less its
 * chat tower and its memory per screen: a browser does not say which screen
 * it is on.
 */
import { split, tidy } from "./screenGrid";
import {
  type Part,
  type PartKind,
  MAX_PARTS,
  MAX_ROWS,
  MAX_SHORTCUTS,
  PART_KINDS,
  makePart as make,
  ownFile,
  partId,
} from "./screenPart";

export {
  type Part,
  type PartKind,
  MAX_CELLS,
  MAX_PARTS,
  MAX_ROWS,
  MAX_SHORTCUTS,
  MIN_PARTS,
  PART_KINDS,
  partId,
  wideOf,
} from "./screenPart";

/**
 * Off; on while the window is tall (it follows a screen turned on its
 * side by itself); or on whatever the window's shape
 */
export type ScreenLayoutMode = "off" | "auto" | "always";

/** How large the parts draw their text and pictures */
export type TextSize = "normal" | "large" | "larger";

/** The zoom of each text size */
export const TEXT_ZOOM: Record<TextSize, number> = {
  normal: 1,
  large: 1.15,
  larger: 1.3,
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
  /** the ready arrangement in use; `own` for one built by hand */
  arrangement: ArrangementId;
  /** the parts each arrangement had when it was left */
  kept?: Partial<Record<ArrangementId, Part[]>>;
};

/** Most setups kept, and the longest name */
export const MAX_SETUPS = 6;
export const MAX_SETUP_NAME = 32;

/** A window at least 1.2 times as high as wide counts as tall */
export const TALL_QUERY = "(max-aspect-ratio: 5/6)";

/** The ready arrangements, in the order the settings show them */
export const ARRANGEMENTS = [
  "gamer",
  "two",
  "streamer",
  "reader",
  "own",
] as const;
export type ArrangementId = (typeof ARRANGEMENTS)[number];

/** An arrangement as it is before anyone changes it (`second`: a place to keep) */
export function fresh(id: ArrangementId, second?: string): Part[] {
  switch (id) {
    // the call's stage over its chat; where you are folded under them
    case "gamer":
      return [
        make("stage", 54),
        make("callchat", 40),
        { ...make("here", 6), folded: true },
      ];
    case "two":
      return [make("here", 50), make("place", 50, second)];
    case "streamer":
      return [make("call", 20), make("mentions", 24), make("here", 56)];
    case "reader":
      return [make("channels", 34), make("here", 66)];
    case "own":
      return [make("chips", 5), make("here", 95)];
  }
}

export const defaultScreenLayout = (): ScreenLayoutState => ({
  mode: "off",
  parts: fresh("own"),
  arrangement: "own",
});

/** Only places inside the app: a path starting with one slash */
const cleanPath = (path: unknown) =>
  typeof path === "string" &&
  /^\/(?!\/)[\w\-/.~%:@]*$/.test(path) &&
  path.length < 300
    ? path
    : undefined;

/**
 * The parts as they may be drawn: known kinds, exactly one `here` (first if
 * it was lost), one to twelve parts in at most eight rows, sizes sound, only
 * places inside the app and pictures of our own. Parts saved before rows
 * existed read as one part a row.
 */
export function cleanParts(input: unknown): Part[] {
  const ids = new Set<string>();
  let here = false;
  let parts = (Array.isArray(input) ? (input as Partial<Part>[]) : []).flatMap(
    (raw): Part[] => {
      if (!raw || typeof raw !== "object") return [];
      const kind = raw.kind as PartKind;
      if (!PART_KINDS.includes(kind)) return [];
      // one `here`, the first kept
      if (kind === "here") {
        if (here) return [];
        here = true;
      }
      const id =
        typeof raw.id === "string" && raw.id && !ids.has(raw.id)
          ? raw.id
          : partId();
      ids.add(id);
      const path = kind === "place" ? cleanPath(raw.path) : undefined;
      const items =
        kind === "shortcuts" && Array.isArray(raw.items)
          ? [...new Set(raw.items.flatMap((item) => cleanPath(item) ?? []))]
          : [];
      return [
        {
          id,
          kind,
          size: raw.size as number,
          ...(path ? { path } : {}),
          ...(raw.folded === true ? { folded: true } : {}),
          ...(raw.beside === true ? { beside: true } : {}),
          ...(raw.wide === undefined ? {} : { wide: raw.wide }),
          ...(items.length ? { items: items.slice(0, MAX_SHORTCUTS) } : {}),
          ...(kind === "picture" && ownFile(raw.file)
            ? { file: raw.file }
            : {}),
        },
      ];
    },
  );
  if (!here) parts = [make("here", 50), ...parts];
  // too many: drop from the end, never "where I am"
  while (parts.length > MAX_PARTS)
    parts.splice(
      parts.findLastIndex((part) => part.kind !== "here"),
      1,
    );
  return tidy(parts);
}

const isArrangement = (id: unknown): id is ArrangementId =>
  ARRANGEMENTS.includes(id as ArrangementId);

/** Whatever was saved, as a layout that works */
export function cleanScreenLayout(input: unknown): ScreenLayoutState {
  const raw = (input ?? {}) as Partial<ScreenLayoutState>;
  const mode: ScreenLayoutMode =
    raw.mode === "always"
      ? "always"
      : // "tall" (an old "Always") has followed the window since
        (raw.mode as string) === "tall" || raw.mode === "auto"
        ? "auto"
        : "off";
  const text: TextSize | undefined =
    raw.text === "large" || raw.text === "larger" ? raw.text : undefined;
  const setups = cleanSetups(raw.setups);
  const kept: ScreenLayoutState["kept"] = {};
  for (const [id, parts] of Object.entries(raw.kept ?? {}))
    if (isArrangement(id) && Array.isArray(parts)) kept[id] = cleanParts(parts);
  return {
    mode,
    // (a layout from before the arrangements was built by hand)
    arrangement: isArrangement(raw.arrangement) ? raw.arrangement : "own",
    parts: cleanParts(
      Array.isArray(raw.parts) && raw.parts.length ? raw.parts : fresh("own"),
    ),
    ...(text ? { text } : {}),
    ...(setups.length ? { setups } : {}),
    ...(Object.keys(kept).length ? { kept } : {}),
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
    setups.push({
      id,
      name,
      parts: cleanParts(raw.parts),
      ...(raw.text === "large" || raw.text === "larger"
        ? { text: raw.text }
        : {}),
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
  mode === "always" || (mode === "auto" && tallWindow);

/**
 * Switch to a ready arrangement, and on: the parts (and sizes) of the one
 * left are kept, the one picked comes back as it was left, or fresh
 */
export function pickArrangement(
  state: ScreenLayoutState,
  id: ArrangementId,
): ScreenLayoutState {
  const on = state.mode === "off" ? { ...state, mode: "auto" as const } : state;
  if (state.arrangement === id) return on;
  const second = state.parts.find((part) => part.kind === "place")?.path;
  return {
    ...on,
    arrangement: id,
    kept: { ...state.kept, [state.arrangement]: state.parts },
    parts: state.kept?.[id] ?? (id === "own" ? state.parts : fresh(id, second)),
  };
}

/** Arranging starts: the parts are on, whatever the window's shape */
export const modeToArrange = (
  mode: ScreenLayoutMode,
  tallWindow: boolean,
): ScreenLayoutMode => (tallWindow && mode !== "always" ? "auto" : "always");

/** The picture copies some arrangement, setup or kept one still shows */
export function picturesUsed(state: ScreenLayoutState): Set<string> {
  const all = [
    state.parts,
    ...Object.values(state.kept ?? {}),
    ...(state.setups ?? []).map((setup) => setup.parts),
  ].flat();
  return new Set(all.flatMap((part) => part.file ?? []));
}

/** A place chosen or taken back; no more than MAX_SHORTCUTS */
export function toggleShortcut(items: string[], path: string): string[] {
  if (items.includes(path)) return items.filter((item) => item !== path);
  return items.length < MAX_SHORTCUTS ? [...items, path] : items;
}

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
    if (next.kind !== "shortcuts") delete next.items;
    if (next.kind !== "picture") delete next.file;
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
  const shown = {
    kind,
    path: kind === "place" ? (path ?? target.path) : undefined,
  };
  if (kind === target.kind) return updatePart(parts, id, shown);
  // the place you are never disappears: it changes with the part that was
  // `here`, or moves to the next one
  const other =
    kind === "here"
      ? parts.find((part) => part.kind === "here")
      : target.kind === "here"
        ? parts.find((part) => part.id !== id)
        : undefined;
  if (target.kind === "here" && !other) return parts;
  const next = updatePart(parts, id, shown);
  if (!other) return next;
  return updatePart(
    next,
    other.id,
    kind === "here"
      ? {
          kind: target.kind,
          path: target.path,
          items: target.items,
          file: target.file,
        }
      : { kind: "here" },
  );
}

/**
 * Split view on a tall window (proposal 0040): the side tab shows in the
 * first `place` part. With none, the part where you are is split and the
 * new half under it shows the side tab; with no place left, the last
 * part that is not where you are shows it instead.
 */
export function withSidePart(parts: Part[], path: string): Part[] {
  if (parts.some((part) => part.kind === "place")) return parts;
  const here = parts.find((part) => part.kind === "here");
  const rows = parts.filter((part) => !part.beside).length;
  if (parts.length < MAX_PARTS && rows < MAX_ROWS && here)
    return split(parts, here.id, "place", path);
  const last = parts.findLast((part) => part.kind !== "here");
  return last ? setKind(parts, last.id, "place", path) : parts;
}

/** The part that shows the split view's side tab: the first `place` part */
export const sidePartId = (parts: Part[]) =>
  parts.find((part) => part.kind === "place")?.id;
