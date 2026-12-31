import { isOpenableUrl } from "../modal/modals/openableUrl";

const OURS = ["zrzur.com", "zrzur.cc", "localhost"];

/**
 * An address a page asks to open. Nothing of the app is ever done by such a
 * link (no invite, no sign-in, no gift): our own sites are not opened at
 * all, nor anything that is not a plain web address with a name.
 * @param ours addresses this app uses
 */
export function allowedLink(url: string, ours: (string | undefined)[]) {
  let to: URL;
  try {
    to = new URL(url);
  } catch {
    return undefined;
  }
  if (!isOpenableUrl(to) || to.username || to.password) return undefined;
  const host = to.hostname.replace(/\.+$/, "").toLowerCase();
  // a name, not a number of a machine in the person's own network
  if (!/[a-z]/.test(host.split(".").pop() ?? "") || host.includes(":"))
    return undefined;
  const hosts = ours.flatMap((a) => {
    try {
      return a ? [new URL(a).hostname] : [];
    } catch {
      return [];
    }
  });
  if ([...OURS, ...hosts].some((s) => host === s || host.endsWith(`.${s}`)))
    return undefined;
  return to;
}
