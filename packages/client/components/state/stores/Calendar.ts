import { AbstractSyncedStore } from ".";
import { State } from "..";

/** A tournament someone put in their calendar */
export type CalendarTournament = {
  /** The server it belongs to */
  server: string;
  /** Its name when it was added (the page shows the current one) */
  name: string;
  /** When it starts, ISO 8601 */
  starts_at: string;
  /** The game's name, for the line under it */
  game?: string;
};

/** Something of your own in your calendar (an appointment, a reminder) */
export type CalendarEntry = {
  /** At most 100 characters */
  title: string;
  /** When it starts, ISO 8601 */
  starts_at: string;
  /** When it ends, ISO 8601, after the start */
  ends_at?: string;
  /** At most 500 characters */
  note?: string;
};

/** Tournaments in the calendar, by tournament id; your own entries by id */
export type TypeCalendar = {
  tournaments: Record<string, CalendarTournament>;
  entries?: Record<string, CalendarEntry>;
};

/** Most entries of your own kept (the oldest added are dropped past this) */
const ENTRY_LIMIT = 300;
export const ENTRY_TITLE_MAX = 100;
export const ENTRY_NOTE_MAX = 500;
/** The id of an entry of your own: made on this device */
const ENTRY_ID = /^p[0-9a-z]{6,24}$/;

/** A new id for an entry of your own */
export function newEntryId() {
  const random = new Uint32Array(2);
  crypto.getRandomValues(random);
  return `p${Date.now().toString(36)}${[...random].map((n) => n.toString(36)).join("")}`.slice(
    0,
    25,
  );
}

/** Most tournaments kept (the oldest added are dropped past this) */
const LIMIT = 300;

const ID = /^[0-9A-Z]{26}$/;

/**
 * The account's own calendar (owner, 2026-12-07: "Add to calendar" puts a
 * tournament in the calendar in your account, beside the events you said
 * you go to). Synced with the account, so it is the same on every device.
 */
export class Calendar extends AbstractSyncedStore<"calendar", TypeCalendar> {
  /**
   * Construct store
   * @param state State
   */
  constructor(state: State) {
    super(state, "calendar");
    this.tournaments = this.tournaments.bind(this);
    this.has = this.has.bind(this);
    this.add = this.add.bind(this);
    this.remove = this.remove.bind(this);
    this.entries = this.entries.bind(this);
    this.entry = this.entry.bind(this);
    this.saveEntry = this.saveEntry.bind(this);
    this.removeEntry = this.removeEntry.bind(this);
  }

  /**
   * Hydrate external context
   */
  hydrate(): void {
    /** nothing needs to be done */
  }

  /**
   * Generate default values
   */
  default(): TypeCalendar {
    return { tournaments: {}, entries: {} };
  }

  /**
   * Validate the given data to see if it is compliant and return a compliant object
   */
  clean(input: Partial<TypeCalendar>): TypeCalendar {
    const tournaments: TypeCalendar["tournaments"] = {};
    const entries = Object.entries(input?.tournaments ?? {}).slice(-LIMIT);
    for (const [id, item] of entries) {
      if (!ID.test(id) || !item || typeof item !== "object") continue;
      const { server, name, starts_at, game } = item as CalendarTournament;
      if (typeof server !== "string" || !ID.test(server)) continue;
      if (typeof name !== "string" || !name || name.length > 200) continue;
      if (typeof starts_at !== "string" || Number.isNaN(Date.parse(starts_at)))
        continue;
      tournaments[id] = {
        server,
        name,
        starts_at,
        ...(typeof game === "string" && game.length <= 200 ? { game } : {}),
      };
    }
    const own: Record<string, CalendarEntry> = {};
    const list = Object.entries(input?.entries ?? {}).slice(-ENTRY_LIMIT);
    for (const [id, item] of list) {
      if (!ENTRY_ID.test(id) || !item || typeof item !== "object") continue;
      const { title, starts_at, ends_at, note } = item as CalendarEntry;
      if (typeof title !== "string") continue;
      const name = title.trim().slice(0, ENTRY_TITLE_MAX);
      if (!name) continue;
      const start = typeof starts_at === "string" ? Date.parse(starts_at) : NaN;
      if (Number.isNaN(start)) continue;
      const end = typeof ends_at === "string" ? Date.parse(ends_at) : NaN;
      own[id] = {
        title: name,
        starts_at: new Date(start).toISOString(),
        ...(end > start ? { ends_at: new Date(end).toISOString() } : {}),
        ...(typeof note === "string" && note.trim()
          ? { note: note.trim().slice(0, ENTRY_NOTE_MAX) }
          : {}),
      };
    }
    return { tournaments, entries: own };
  }

  /**
   * Your own entries, soonest first
   */
  entries(): (CalendarEntry & { id: string })[] {
    return Object.entries(this.get().entries ?? {})
      .map(([id, item]) => ({ id, ...item }))
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  }

  /**
   * One of your own entries
   */
  entry(id: string): CalendarEntry | undefined {
    return this.get().entries?.[id];
  }

  /**
   * Add or change an entry of your own; false when it is not valid
   */
  saveEntry(id: string, item: CalendarEntry): boolean {
    const cleaned = this.clean({ tournaments: {}, entries: { [id]: item } })
      .entries?.[id];
    if (!cleaned) return false;
    this.set("entries", { ...(this.get().entries ?? {}), [id]: cleaned });
    return true;
  }

  /**
   * Take an entry of your own out of the calendar
   */
  removeEntry(id: string) {
    this.set("entries", id, undefined as never);
  }

  /**
   * Tournaments in the calendar, soonest first
   */
  tournaments(): (CalendarTournament & { id: string })[] {
    return Object.entries(this.get().tournaments ?? {})
      .map(([id, item]) => ({ id, ...item }))
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  }

  /**
   * Whether a tournament is in the calendar
   */
  has(id: string): boolean {
    return !!this.get().tournaments?.[id];
  }

  /**
   * Put a tournament in the calendar (or bring its details up to date)
   */
  add(id: string, item: CalendarTournament) {
    const cleaned = this.clean({ tournaments: { [id]: item } }).tournaments;
    if (!cleaned[id]) return;
    this.set("tournaments", { ...(this.get().tournaments ?? {}), ...cleaned });
  }

  /**
   * Take a tournament out of the calendar
   */
  remove(id: string) {
    // a store merges objects: the key itself has to be cleared
    this.set("tournaments", id, undefined as never);
  }
}
