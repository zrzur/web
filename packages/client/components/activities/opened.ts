import { readActivityLink } from "./links";

/** The address the app was opened with, before its router changes it */
let opened: string | undefined = location.href;

/** Once, for the first who is signed in here */
export function takeOpened() {
  const link = readActivityLink(opened);
  opened = undefined;
  return link;
}
