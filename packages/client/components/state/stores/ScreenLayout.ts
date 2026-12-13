import { State } from "..";

import { AbstractStore } from ".";
import {
  type Part,
  type PresetId,
  type ScreenLayoutMode,
  type ScreenLayoutState,
  type TextSize,
  cleanScreenLayout,
  defaultScreenLayout,
  preset,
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

  /** Off, always, or while the window is tall */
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
    this.set("parts", cleanScreenLayout({ mode: "off", parts }).parts);
  }

  /** How large the parts draw text (normal, large, larger) */
  get text(): TextSize {
    return this.get().text ?? "normal";
  }

  setText(text: TextSize) {
    this.set("text", text === "normal" ? undefined : text);
  }

  /** Start again from a ready arrangement */
  usePreset(id: PresetId) {
    const second = this.parts.find((part) => part.kind === "place")?.path;
    this.setParts(preset(id, second));
  }
}
