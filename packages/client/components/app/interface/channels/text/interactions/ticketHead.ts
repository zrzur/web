export type TicketHead = {
  kind: "opened" | "closed" | "reopened" | "taken";
  user: string;
};

/**
 * The server's ticket lines ("🎫 <@id>", "🔒 **Ticket closed** · <@id>",
 * "🔓 <@id>", "🙋 <@id>") as a heading the app draws itself
 */
export function ticketHeadOf(content: string): TicketHead | undefined {
  const match = content
    .trim()
    .match(
      /^(🎫|🔒|🔓|🙋)\uFE0F?\s*(?:\*\*[^*]{1,60}\*\*\s*·\s*)?<@([0-9A-HJKMNP-TV-Z]{26})>$/u,
    );
  if (!match) return undefined;
  const kind = (
    { "🎫": "opened", "🔒": "closed", "🔓": "reopened", "🙋": "taken" } as const
  )[match[1] as "🎫" | "🔒" | "🔓" | "🙋"];
  return { kind, user: match[2] };
}
