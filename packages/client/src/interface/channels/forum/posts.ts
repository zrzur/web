import { createSignal } from "solid-js";

import { decodeTime } from "ulid";

/** Posts a forum keeps at its top (the server's limit) */
export const MAX_PINNED = 5;

/**
 * Whether the server gives a forum's posts page by page with their first
 * messages (27.1); an older one gives the last hundred threads.
 */
export const [pagesKnown, setPagesKnown] = createSignal(false);

/** The parts of a forum post (a thread) the list needs */
export type PostLike = {
  id: string;
  parentId?: string;
  lastMessageId?: string;
  name?: string;
  thread?: { archived: boolean; tags: string[]; pinned?: boolean };
};

/** Last activity of a post: its last message, or when it was made */
export function activity(post: PostLike) {
  return decodeTime(post.lastMessageId ?? post.id);
}

export type PostSort = "Activity" | "Created";

export type PostFilter = {
  archived: boolean;
  /** Posts with any of these; none: all */
  tags?: string[];
  /** Part of the title */
  title?: string;
  sort?: PostSort;
  /** Where the loaded pages end: what lies behind it waits for its page */
  floor?: string;
};

/** The place of a post in the order asked for (ids sort by time) */
const place = (post: PostLike, sort?: PostSort) =>
  sort === "Created" ? post.id : (post.lastMessageId ?? post.id);

const down = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);

/**
 * The posts of a forum that match the filter: pinned ones first, then in
 * the order asked for (the most recently active first)
 */
export function forumPosts<T extends PostLike>(
  channels: T[],
  forumId: string,
  filter: PostFilter,
): T[] {
  const title = filter.title?.trim().toLowerCase();
  const { tags, floor, sort } = filter;
  return channels
    .filter(
      (channel) =>
        channel.parentId === forumId &&
        !!channel.thread &&
        channel.thread.archived === filter.archived &&
        (!tags?.length ||
          channel.thread.tags.some((tag) => tags.includes(tag))) &&
        (!title || !!channel.name?.toLowerCase().includes(title)) &&
        (!floor || !!channel.thread.pinned || place(channel, sort) >= floor),
    )
    .sort(
      (a, b) =>
        Number(b.thread!.pinned ?? false) - Number(a.thread!.pinned ?? false) ||
        down(place(a, sort), place(b, sort)),
    );
}
