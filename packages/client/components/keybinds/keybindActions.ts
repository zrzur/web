import { deviceMac } from "./active";

export enum KeybindAction {
  /**
   * Navigate to channel above current channel
   */
  NAVIGATION_CHANNEL_UP = "navigation_channel_up",

  /**
   * Navigate to channel below current channel
   */
  NAVIGATION_CHANNEL_DOWN = "navigation_channel_down",

  /**
   * Navigate to server above current server
   */
  NAVIGATION_SERVER_UP = "navigation_server_up",

  /**
   * Navigate to server below current server
   */
  NAVIGATION_SERVER_DOWN = "navigation_server_down",

  /**
   * Navigate to the nearest unread channel above the current one
   */
  NAVIGATION_UNREAD_UP = "navigation_unread_up",

  /**
   * Navigate to the nearest unread channel below the current one
   */
  NAVIGATION_UNREAD_DOWN = "navigation_unread_down",

  /**
   * Mark channel as read, jump to the end of conversation, and focus composition
   */
  CHAT_JUMP_END = "chat_jump_end",

  /**
   * Mark server as read
   */
  CHAT_MARK_SERVER_AS_READ = "chat_mark_server_as_read",

  /**
   * Focus the message composition
   */
  CHAT_FOCUS_COMPOSITION = "chat_focus_composition",

  /**
   * Remove attachment or reply from message composition
   */
  CHAT_REMOVE_COMPOSITION_ELEMENT = "chat_remove_composition_element",

  /**
   * Cancel editing the current message
   */
  CHAT_CANCEL_EDITING = "chat_cancel_editing",

  /**
   * Close the currently active modal
   */
  CLOSE_MODAL = "close_modal",

  /**
   * Close the currently floating element
   */
  CLOSE_FLOATING = "close_floating",

  /**
   * Close the open and ephemeral sidebar
   */
  CLOSE_SIDEBAR = "close_sidebar",

  /**
   * Leave message selection mode
   */
  CANCEL_MESSAGE_SELECTION = "cancel_message_selection",
}

/**
 * Priority of actions relative to each other
 */
export const ACTION_PRIORITY: KeybindAction[] = [
  // 'Escape' bindings
  KeybindAction.CLOSE_FLOATING,
  KeybindAction.CLOSE_MODAL,
  KeybindAction.CANCEL_MESSAGE_SELECTION,
  KeybindAction.CLOSE_SIDEBAR,
  KeybindAction.CHAT_CANCEL_EDITING,
  KeybindAction.CHAT_REMOVE_COMPOSITION_ELEMENT,
  KeybindAction.CHAT_MARK_SERVER_AS_READ,
  KeybindAction.CHAT_JUMP_END,

  // Navigation conflicts
  KeybindAction.NAVIGATION_SERVER_UP,
  KeybindAction.NAVIGATION_SERVER_DOWN,
  KeybindAction.NAVIGATION_CHANNEL_UP,
  KeybindAction.NAVIGATION_CHANNEL_DOWN,
  KeybindAction.NAVIGATION_UNREAD_UP,
  KeybindAction.NAVIGATION_UNREAD_DOWN,

  // ... all others
  KeybindAction.CHAT_FOCUS_COMPOSITION,
];

/**
 * Actions on a plain Escape press (fixed, not changeable), in priority
 * order: the start of ACTION_PRIORITY without "mark the server as read"
 */
export const ESCAPE_ACTIONS: KeybindAction[] = ACTION_PRIORITY.slice(
  0,
  8,
).filter((action) => action !== KeybindAction.CHAT_MARK_SERVER_AS_READ);

/** Shortcuts on keys the message editor also uses for its lines */
const LINE_KEYS = new Set<KeybindAction>([
  KeybindAction.NAVIGATION_CHANNEL_UP,
  KeybindAction.NAVIGATION_CHANNEL_DOWN,
  KeybindAction.NAVIGATION_UNREAD_UP,
  KeybindAction.NAVIGATION_UNREAD_DOWN,
]);

/**
 * Filter keybinds with special logic
 * @param keybind Keybind to filter
 * @param event The key press
 * @param currentlyBound Other keybinds currently bound
 * @returns Whether to include this keybind
 */
export function keybindFilter(
  keybind: KeybindAction,
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey">,
  currentlyBound: Record<KeybindAction, number>,
  target: HTMLElement | null,
) {
  // Alt+arrows (and with Shift) move and copy lines in a draft of several
  // lines: there they belong to the editor, and the channel stays
  if (
    LINE_KEYS.has(keybind) &&
    (target?.closest?.(".cm-content")?.querySelectorAll(".cm-line").length ??
      0) > 1
  )
    return false;
  // on a Mac, Option+arrows move by word and paragraph in a text field
  if (
    LINE_KEYS.has(keybind) &&
    deviceMac() &&
    (target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement)
  )
    return false;

  if (keybind === KeybindAction.CHAT_FOCUS_COMPOSITION) {
    // don't allow focusing if modal/floating is open
    // or if we're editing a message
    if (
      currentlyBound[KeybindAction.CLOSE_FLOATING] ||
      currentlyBound[KeybindAction.CLOSE_MODAL] ||
      currentlyBound[KeybindAction.CHAT_CANCEL_EDITING]
    )
      return false;

    // don't allow focusing if another input element is currently being typed into
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target?.nodeName === "MDUI-TEXT-FIELD" ||
      // the message box itself (CodeMirror) and any other editable text:
      // typing there stays there (with two boxes on screen, a key in one
      // used to move the focus to the other)
      target?.isContentEditable ||
      !!target?.closest?.("[contenteditable]:not([contenteditable='false'])")
    )
      return false;

    // don't allow focusing if modifier key is pressed... except for paste
    if (
      (event.ctrlKey || event.metaKey) &&
      !(event.key === "v" || event.key === "a")
    )
      return false;
  }

  return true;
}
