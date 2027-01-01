import { type OwnLinkOptions, inAppPath } from "@revolt/modal/modals/ownLink";

import { openText } from "./inviteCodes";

/** At most this many cards under one message */
const CARDS = 3;

const ID = "[0-9A-HJKMNP-TV-Z]{26}";
/** A channel mention, or an address up to the next space or mark */
const PLACES = new RegExp(`<#(${ID})>|https?://[^\\s<>()\\[\\]"«»]+`, "g");
const CHANNEL_PATH = new RegExp(`^/server/${ID}/channel/(${ID})(?:[/?#].*)?$`);

/** Links to places go out on the short domain too, whichever app made them */
const PLACE_HOSTS = ["zrzur.cc", "zrzur.com"];

function pathOf(link: string, options: OwnLinkOptions) {
  const own = inAppPath(link, options);
  if (own) return own;
  const url = URL.canParse(link) ? new URL(link) : undefined;
  return url?.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    PLACE_HOSTS.includes(url.hostname)
    ? url.pathname
    : "";
}

/**
 * The channels a message names, by a mention or by their address, each once
 * and in their order. The caller keeps the voice rooms among them. Not for
 * those in code, behind a spoiler or for addresses in `<…>`.
 */
export function namedChannels(
  content: string | undefined | null,
  options: OwnLinkOptions = {},
): string[] {
  if (!content) return [];
  const found = new Set<string>();
  for (const text of openText(content))
    for (const match of text.matchAll(PLACES)) {
      if (match[1]) found.add(match[1]);
      else if (text[match.index - 1] !== "<") {
        const link = match[0].replace(/[.,!?;:،؛؟*_~]+$/, "");
        const id = CHANNEL_PATH.exec(pathOf(link, options))?.[1];
        if (id) found.add(id);
      }
    }
  return [...found];
}

/** The first rooms of these that get a card */
export const withCards = <T>(rooms: T[]) => rooms.slice(0, CARDS);
