import { createSignal } from "solid-js";

/**
 * The thread open beside its channel on desktop: the channel stays where it
 * is and the thread sits in a panel at its side. Phones and tablets open a
 * thread as its own page instead.
 */
export interface ThreadBeside {
  /** The channel the thread belongs to */
  parentId: string;
  /** The thread */
  threadId: string;
}

const [threadBeside, setThreadBeside] = createSignal<ThreadBeside>();

/** The thread open beside `parentId`, if any */
export function threadBesideOf(parentId: string) {
  const open = threadBeside();
  return open?.parentId === parentId ? open.threadId : undefined;
}

/** Open a thread beside its channel (replaces one already open) */
export function openThreadBeside(parentId: string, threadId: string) {
  setThreadBeside({ parentId, threadId });
}

/**
 * Open a thread from its channel: beside it on desktop while that channel is
 * on screen, as its own page otherwise (phones, tablets, search results of
 * another channel)
 * @param thread The thread
 * @param where What is on screen: desktop layout, the channel shown
 * @param navigate Goes to a path
 */
export function showThread(
  thread: { id: string; parentId?: string; serverId?: string },
  where: { desktop: boolean; channelId?: string },
  navigate: (path: string) => void,
) {
  if (where.desktop && thread.parentId && where.channelId === thread.parentId) {
    openThreadBeside(thread.parentId, thread.id);
  } else {
    navigate(`/server/${thread.serverId}/channel/${thread.id}`);
  }
}

/** Close the thread beside `parentId` (all of them without an id) */
export function closeThreadBeside(parentId?: string) {
  if (!parentId || threadBeside()?.parentId === parentId) {
    setThreadBeside(undefined);
  }
}
