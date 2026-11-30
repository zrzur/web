/**
 * The flash check off the page's own thread (flashPool.ts): a long moving
 * file took seconds, and the studio froze while it ran.
 */
import type { CommunityKind } from "../communityApi";

import { checkFlashing } from "./flashCheck";

type Ask = {
  id: number;
  bytes: ArrayBuffer;
  type: string;
  kind: CommunityKind;
};

// a worker's own scope (the page types know only a window's)
const scope = self as unknown as Worker;

scope.onmessage = async (event: MessageEvent<Ask>) => {
  const { id, bytes, type, kind } = event.data;
  try {
    const result = await checkFlashing(bytes, type, kind);
    scope.postMessage({ id, result });
  } catch {
    scope.postMessage({ id });
  }
};
