import { State } from "..";

import { AbstractSyncedStore } from ".";

/** Most conversations and channels one person may pin (the server checks it too) */
export const PINS_MAX = 20;

export interface TypePins {
  /**
   * Pinned direct messages, groups and server channels, in pin order.
   * Synced as the account setting `pins`, so pins follow the person to
   * every device (the mobile app reads the same key).
   */
  channels: string[];
}

/**
 * Distinct, non-empty ids, at most {@link PINS_MAX}, in their order
 * @param input Stored value
 */
export function cleanPins(input: unknown): string[] {
  const out: string[] = [];
  for (const id of Array.isArray(input) ? input : []) {
    if (typeof id === "string" && id && id.length <= 64 && !out.includes(id))
      out.push(id);
    if (out.length === PINS_MAX) break;
  }
  return out;
}

/**
 * Put pinned items first, in pin order; the rest keep their own order
 * @param items Items in their usual order
 * @param pins Pinned ids
 * @param id How to read an item's id
 */
export function pinnedFirst<T>(
  items: T[],
  pins: string[],
  id: (item: T) => string,
): T[] {
  if (!pins.length) return items;
  const rank = new Map(pins.map((pin, index) => [pin, index]));
  const pinned = items
    .filter((item) => rank.has(id(item)))
    .sort((a, b) => rank.get(id(a))! - rank.get(id(b))!);
  return [...pinned, ...items.filter((item) => !rank.has(id(item)))];
}

/**
 * Pinned conversations and channels
 */
export class Pins extends AbstractSyncedStore<"pins", TypePins> {
  constructor(state: State) {
    super(state, "pins");
    this.toggle = this.toggle.bind(this);
    this.isPinned = this.isPinned.bind(this);
  }

  hydrate(): void {
    /** nothing needs to be done */
  }

  default(): TypePins {
    return { channels: [] };
  }

  clean(input: Partial<TypePins>): TypePins {
    return { channels: cleanPins(input?.channels) };
  }

  /**
   * Pinned ids in pin order
   */
  list(): string[] {
    return this.get()?.channels ?? [];
  }

  isPinned(channelId: string): boolean {
    return this.list().includes(channelId);
  }

  /**
   * Whether another pin fits
   */
  full(): boolean {
    return this.list().length >= PINS_MAX;
  }

  /**
   * Pin or unpin. Returns false when the pin did not fit (already
   * {@link PINS_MAX} pinned); unpinning always works.
   * @param channelId Channel to pin or unpin
   * @param known Ids that still exist: pins of channels that are gone make
   *   room and are dropped as the list is saved
   */
  toggle(channelId: string, known?: (id: string) => boolean): boolean {
    const current = this.list();
    if (current.includes(channelId)) {
      this.set(
        "channels",
        current.filter((id) => id !== channelId),
      );
      return true;
    }
    const kept = known ? current.filter(known) : current;
    if (kept.length >= PINS_MAX) return false;
    this.set("channels", [...kept, channelId]);
    return true;
  }
}
