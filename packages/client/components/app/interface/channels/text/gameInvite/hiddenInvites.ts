import { createSignal } from "solid-js";

/** Where "Not now" is remembered on this device */
const KEY = "zrzur:game-invites-hidden";
/** Invites remembered at most (they expire within an hour anyway) */
const KEEP = 200;

function load(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string").slice(-KEEP)
      : [];
  } catch {
    return [];
  }
}

const [hidden, setHidden] = createSignal<string[]>(load());

/** Whether you pressed "Not now" on this invite (on this device) */
export function inviteHidden(id: string): boolean {
  return hidden().includes(id);
}

/** "Not now": the invite is hidden for you only; nobody is told */
export function hideInvite(id: string): void {
  const next = [...hidden().filter((kept) => kept !== id), id].slice(-KEEP);
  setHidden(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // private browsing: hidden until the page reloads
  }
}
