import { activeKeymap, deviceMac } from "@revolt/keybinds/active";
import { comboLabel } from "@revolt/keybinds/keyLabels";
import type { ShortcutId } from "@revolt/keybinds/keymap";
import { comboKeys } from "@revolt/keybinds/keymapRules";

/** The keys of a shortcut as the person set them, e.g. "Ctrl+Shift+M" */
export function shortcutText(id: ShortcutId): string {
  const mac = deviceMac();
  return comboLabel(comboKeys(activeKeymap().byId[id]), mac).join(
    mac ? "" : "+",
  );
}
