import type { Part, PartKind } from "@revolt/state/stores/screenLayoutLogic";

/** What the bars, covers and boxes ask of the board that holds the parts */
export type Board = {
  /** Its size (px) */
  size: () => { w: number; h: number };
  parts: () => Part[];
  /** A change of the parts: it moves, and can be undone while arranging */
  commit: (next: Part[]) => void;
  /** The part now choosing its place */
  picking: () => string | undefined;
  setPicking: (id?: string) => void;
  /** A new part; what a place, a picture or shortcuts show is asked at once */
  add: (kind: PartKind, path?: string) => void;
  /** Choose the place, the picture or the shortcuts of a part */
  changeContent: (part: Part) => void;
  /** A press on a grip or a cover that may become a lift */
  press: (id: string, event: PointerEvent) => void;
};
