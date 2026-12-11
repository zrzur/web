import { State } from "..";

import { AbstractStore } from ".";
import { TabsState, cleanTabs } from "./tabsLogic";

/**
 * Saved in-app tabs, on this device only (never synced). Empty (null)
 * until the user turns tabs on in Settings, and emptied again when they
 * turn them off.
 */
export type TypeTabs = { saved: TabsState | null };

/**
 * In-app tabs store (P7-19)
 */
export class Tabs extends AbstractStore<"tabs", TypeTabs> {
  /**
   * Construct store
   * @param state State
   */
  constructor(state: State) {
    super(state, "tabs");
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
  default(): TypeTabs {
    return { saved: null };
  }

  /**
   * Validate the given data to see if it is compliant and return a compliant object
   */
  clean(input: Partial<TypeTabs>): TypeTabs {
    return { saved: cleanTabs(input?.saved) ?? null };
  }

  /**
   * Tabs saved on this device, if any
   */
  get saved(): TabsState | null {
    return this.get().saved;
  }

  /**
   * Save tabs (or forget them with null)
   */
  save(value: TabsState | null) {
    // a plain copy: the tabs may still hold this store's own objects (read
    // back from it at start), which structuredClone cannot copy
    this.set("saved", value === null ? null : (cleanTabs(value) ?? null));
  }
}
