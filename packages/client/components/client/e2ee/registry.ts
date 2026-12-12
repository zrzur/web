import { ReactiveSet } from "@solid-primitives/set";

/**
 * Chats this page knows to be encrypted: one with an encrypted message or a
 * group commit. Only ids, only in memory.
 */
export const encryptedChats = new ReactiveSet<string>();

export function markEncryptedChat(channel: string) {
  if (!encryptedChats.has(channel)) encryptedChats.add(channel);
}
