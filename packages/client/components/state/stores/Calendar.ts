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

/** Tournaments in the calendar, by tournament id */
export type TypeCalendar = {
  tournaments: Record<string, CalendarTournament>;
};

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
    return { tournaments: {} };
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
    return { tournaments };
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
    const rest = { ...(this.get().tournaments ?? {}) };
    delete rest[id];
    this.set("tournaments", rest);
  }
}
