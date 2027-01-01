import { State } from "..";

import { AbstractStore } from ".";
import {
  type ArrangementId,
  type Part,
  type ScreenLayoutMode,
  type ScreenLayoutState,
  type Setup,
  type TextSize,
  applySetup,
  cleanParts,
  cleanScreenLayout,
  defaultScreenLayout,
  fresh,
  modeToArrange,
  pickArrangement,
  picturesUsed,
  removeSetup,
  saveSetup,
} from "./screenLayoutLogic";

/**
 * Screen layout (proposal 0038), on this device only (never synced): a
 * side screen is tall, the main one wide. Off until the person turns it on.
 */
export type TypeScreenLayout = ScreenLayoutState;

export class ScreenLayout extends AbstractStore<
  "screenLayout",
  TypeScreenLayout
> {
  constructor(state: State) {
    super(state, "screenLayout");
  }

  hydrate(): void {
    /** nothing needs to be done */
  }

  default(): TypeScreenLayout {
    return defaultScreenLayout();
  }

  clean(input: Partial<TypeScreenLayout>): TypeScreenLayout {
    return cleanScreenLayout(input);
  }

  /** Off, while the window is tall, or always */
  get mode(): ScreenLayoutMode {
    return this.get().mode;
  }

  setMode(mode: ScreenLayoutMode) {
    this.set("mode", mode);
  }

  /** The parts, top to bottom */
  get parts(): Part[] {
    return this.get().parts;
  }

  /** Save the parts (cleaned, so a slip never breaks the window) */
  setParts(parts: Part[]) {
    this.set("parts", cleanParts(parts));
  }

  /** How large the parts draw text (normal, large, larger) */
  get text(): TextSize {
    return this.get().text ?? "normal";
  }

  setText(text: TextSize) {
    this.set("text", text === "normal" ? undefined : text);
  }

  /** The setups the person saved */
  get setups(): Setup[] {
    return this.get().setups ?? [];
  }

  /** Save the parts and text size under a name (the same name replaces it) */
  saveSetup(name: string) {
    this.setAll(saveSetup(this.get(), name));
  }

  /** Switch to a saved setup */
  useSetup(id: string) {
    this.setAll(applySetup(this.get(), id));
  }

  /** Forget a saved setup */
  removeSetup(id: string) {
    this.setAll(removeSetup(this.get(), id));
  }

  private setAll(next: TypeScreenLayout) {
    const clean = cleanScreenLayout(next);
    this.set("mode", clean.mode);
    this.set("arrangement", clean.arrangement);
    this.set("kept", clean.kept);
    this.set("parts", clean.parts);
    this.set("text", clean.text);
    this.set("setups", clean.setups);
  }

  /** The ready arrangement in use */
  get arrangement(): ArrangementId {
    return this.get().arrangement;
  }

  /** The parts an arrangement has now: in use, as it was left, or fresh */
  partsOf(id: ArrangementId): Part[] {
    if (this.arrangement === id) return this.parts;
    return this.get().kept?.[id] ?? fresh(id);
  }

  /** Switch to a ready arrangement (the one left is kept) */
  pick(id: ArrangementId) {
    this.setAll(pickArrangement(this.get(), id));
  }

  /** On for arranging, whatever the window's shape */
  turnOnToArrange(tall: boolean) {
    this.setMode(modeToArrange(this.mode, tall));
  }

  /** The kept pictures something still shows */
  picturesUsed(): Set<string> {
    return picturesUsed(this.get());
  }
}
