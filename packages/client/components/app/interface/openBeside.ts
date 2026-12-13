/**
 * Open one of the app's places beside the chat (proposal 0041): in the
 * part of its own when the window is in parts (a tall screen: YouTube in
 * the half under the chat), in a new tab while tabs are on, else here.
 */
import { useNavigate } from "@solidjs/router";

import { useState } from "@revolt/state";
import {
  sidePartId,
  updatePart,
  withSidePart,
} from "@revolt/state/stores/screenLayoutLogic";

import { useTabs } from "./desktop/tabs/TabsContext";
import { useScreenLayoutOn } from "./screenLayoutActive";

export function useOpenBeside() {
  const state = useState();
  const tabs = useTabs();
  const navigate = useNavigate();
  const partsOn = useScreenLayoutOn();
  return (path: string) => {
    if (partsOn()) {
      const next = withSidePart(state.screenLayout.parts, path);
      const id = sidePartId(next);
      if (!id) return state.screenLayout.setParts(next);
      // half the window: as tall as all the other parts together (a
      // video in half the screen, not in a strip)
      const side = next.find((part) => part.id === id)!;
      const others = next
        .filter((part) => part.id !== id && !part.folded)
        .reduce((sum, part) => sum + part.size, 0);
      state.screenLayout.setParts(
        updatePart(next, id, {
          path,
          folded: false,
          size: Math.max(side.size, others || side.size),
        }),
      );
      return;
    }
    if (tabs?.enabled() && tabs.openPath(path)) return;
    navigate(path);
  };
}
