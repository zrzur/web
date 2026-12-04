/**
 * Ticket messages a server designs itself: the panel members open tickets
 * from, and the first message of a new ticket. Both are message blocks
 * (cards, text, images, buttons, one menu), posted by the server.
 *
 * The rules here mirror the server's (tickets.rs), so the editor says what
 * is wrong before anything is sent; the server checks all of it again.
 */
import type {
  Component,
  ComponentBlock,
} from "../../../channels/text/interactions/types";

export type { Component, ComponentBlock };

/**
 * Where a design goes: what its buttons may do differs. A panel opens
 * tickets; a ticket's first message and a reminder close, take, save and
 * remind; a closed ticket's message reopens, saves and deletes; the card
 * with the filled-in form has links and the bot's controls only.
 */
export type Place =
  | "panel"
  | "ticket"
  | "reminder"
  | "closed"
  | "answers"
  // written in the ticket when it is opened again or taken
  | "reopened"
  | "claimed"
  // written in the log channel when a ticket is deleted
  | "deleted";

/** A design: plain text above, blocks under it */
export type Design = { content: string; components: ComponentBlock[] };

export const LIMITS = {
  /** Every block and control counts, inside cards too */
  components: 40,
  /** Rows of buttons or menus in one message */
  rows: 5,
  /** Buttons in one row */
  buttons: 5,
  /** Options in one menu */
  options: 25,
  /** All the text of the blocks together */
  text: 4000,
  content: 2000,
  label: 80,
};

export type Kind = {
  id: string;
  name: string;
  emoji?: string;
  description?: string;
};

/** A ticket action a button or menu does: `zt:<action>` */
export type TicketAction =
  | "close"
  | "claim"
  | "transcript"
  | "remind"
  | "reopen"
  | "delete";

/** What a button of a design does */
export type ButtonAction =
  | { type: "open"; kind?: string }
  | { type: "link"; url: string }
  | { type: "bot"; id: string }
  | { type: TicketAction };

export const TICKET_ACTIONS = ["close", "claim", "transcript", "remind"] as const;
export const CLOSED_ACTIONS = ["reopen", "transcript", "delete"] as const;

/** The ticket actions a design in this place may use */
export function actionsOf(place: Place): readonly TicketAction[] {
  if (
    place === "ticket" ||
    place === "reminder" ||
    place === "reopened" ||
    place === "claimed"
  )
    return TICKET_ACTIONS;
  if (place === "closed") return CLOSED_ACTIONS;
  return [];
}

/** A control the server's ticket bot answers: any id but a `zt:` action */
export const isBotControl = (c: Component) =>
  "custom_id" in c &&
  typeof c.custom_id === "string" &&
  !c.custom_id.startsWith("zt:") &&
  !(c.type === "Button" && c.style === "Link");

export function actionOf(button: Component): ButtonAction {
  if (button.type !== "Button") return { type: "open" };
  if (button.style === "Link") return { type: "link", url: button.url ?? "" };
  const id = button.custom_id ?? "";
  if (id.startsWith("zt:open:")) return { type: "open", kind: id.slice(8) };
  if (id === "zt:open") return { type: "open" };
  if (id.startsWith("zt:")) return { type: id.slice(3) as TicketAction };
  return { type: "bot", id };
}

/** The button with a new action, its look kept (a link has its own) */
export function withAction(
  button: Extract<Component, { type: "Button" }>,
  action: ButtonAction,
): Extract<Component, { type: "Button" }> {
  const { url: _url, custom_id: _id, ...rest } = button;
  if (action.type === "link")
    return { ...rest, style: "Link", url: action.url };
  const style = button.style === "Link" ? "Primary" : button.style;
  const custom_id =
    action.type === "open"
      ? action.kind
        ? `zt:open:${action.kind}`
        : "zt:open"
      : action.type === "bot"
        ? action.id
        : `zt:${action.type}`;
  return { ...rest, style, custom_id };
}

/** Values filled in when the message is sent, written as `{name}` */
export const VARIABLES: Record<Place, string[]> = {
  panel: ["server.name"],
  ticket: ["user", "user.name", "server.name", "ticket.number", "ticket.kind"],
  reminder: [
    "user",
    "user.name",
    "staff",
    "server.name",
    "ticket.number",
    "ticket.kind",
  ],
  closed: ["closer", "user", "user.name", "server.name", "ticket.number"],
  reopened: [
    "staff",
    "user",
    "user.name",
    "server.name",
    "ticket.number",
    "ticket.kind",
  ],
  claimed: [
    "staff",
    "user",
    "user.name",
    "server.name",
    "ticket.number",
    "ticket.kind",
  ],
  deleted: [
    "staff",
    "user",
    "user.name",
    "server.name",
    "ticket.number",
    "ticket.kind",
  ],
  answers: [
    "answers",
    "form.title",
    "user",
    "user.name",
    "server.name",
    "ticket.number",
    "ticket.kind",
  ],
};

/** Made-up values for the preview */
export function sampleValues(
  serverName: string,
  /** The editor's own id: `{user}` shows as a mention of them */
  me?: string,
): Record<string, string> {
  return {
    user: me ? `<@${me}>` : "@Sara",
    "user.name": "Sara",
    server: serverName,
    "server.name": serverName,
    "ticket.number": "0042",
    "ticket.kind": "Support",
    staff: me ? `<@${me}>` : "@Team",
    closer: me ? `<@${me}>` : "@Team",
    "form.title": "Tell us more",
    answers: "**Order number**\n> A-1042\n\n**How urgent is it?**\n> Very",
  };
}

/** Fill `{key}` with its value; unknown keys stay as they are */
export function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{([a-z.]+)\}/g, (all, key: string) =>
    key in values ? values[key] : all,
  );
}

export function fillBlocks(
  blocks: ComponentBlock[],
  values: Record<string, string>,
): ComponentBlock[] {
  const component = (c: Component): Component => {
    if (c.type === "Button")
      return { ...c, label: c.label ? fill(c.label, values) : c.label };
    if (c.type !== "StringSelect" && "placeholder" in c && c.placeholder)
      return { ...c, placeholder: fill(c.placeholder, values) } as Component;
    if (c.type === "StringSelect")
      return {
        ...c,
        placeholder: c.placeholder ? fill(c.placeholder, values) : undefined,
        options: c.options.map((o) => ({
          ...o,
          label: fill(o.label, values),
          description: o.description ? fill(o.description, values) : undefined,
        })),
      };
    return c;
  };
  return blocks.map((block): ComponentBlock => {
    switch (block.type) {
      case "Text":
        return { ...block, content: fill(block.content, values) };
      case "Section":
        return {
          ...block,
          text: block.text.map((t) => fill(t, values)),
          button: block.button ? component(block.button) : undefined,
        };
      case "ActionRow":
        return { ...block, components: block.components.map(component) };
      case "Container":
        return { ...block, components: fillBlocks(block.components, values) };
      default:
        return block;
    }
  });
}

/** How much of the limits a design uses */
export function usage(blocks: ComponentBlock[]) {
  let components = 0;
  let rows = 0;
  let text = 0;
  const control = (c: Component) => {
    components++;
    if (c.type === "Button") text += (c.label ?? "").length;
    if (c.type === "StringSelect")
      text +=
        (c.placeholder ?? "").length +
        c.options.reduce(
          (n, o) => n + o.label.length + (o.description ?? "").length,
          0,
        );
  };
  const visit = (list: ComponentBlock[]) => {
    for (const block of list) {
      components++;
      switch (block.type) {
        case "Text":
          text += block.content.length;
          break;
        case "Section":
          text += block.text.join("").length;
          if (block.button) control(block.button);
          break;
        case "ActionRow":
          rows++;
          block.components.forEach(control);
          break;
        case "Container":
          visit(block.components);
          break;
      }
    }
  };
  visit(blocks);
  return { components, rows, text };
}

/** Each control of a design, wherever it sits */
function controls(blocks: ComponentBlock[]): Component[] {
  return blocks.flatMap((block) =>
    block.type === "ActionRow"
      ? block.components
      : block.type === "Section" && block.button
        ? [block.button]
        : block.type === "Container"
          ? controls(block.components)
          : [],
  );
}

/**
 * What stops the design from being sent, in plain words, or nothing.
 * `t` translates; the words are the editor's own.
 */
export function problems(
  design: Design,
  place: Place,
  kinds: Kind[],
  t: {
    empty: string;
    tooMany: string;
    tooLong: string;
    noLabel: string;
    badLink: string;
    emptyText: string;
    noOptions: string;
    noImage: string;
    oneMenu: string;
    noOpen: string;
    /** A control of the bot's own, and no ticket bot to answer it */
    needsBot?: string;
  },
  /** The server has a ticket bot */
  hasBot = false,
): string[] {
  const out = new Set<string>();
  const { components, rows, text } = usage(design.components);
  if (!design.components.length) out.add(t.empty);
  if (components > LIMITS.components || rows > LIMITS.rows)
    out.add(t.tooMany);
  if (text > LIMITS.text || design.content.length > LIMITS.content)
    out.add(t.tooLong);

  const visit = (list: ComponentBlock[]) => {
    for (const block of list) {
      if (block.type === "Text" && !block.content.trim()) out.add(t.emptyText);
      if (block.type === "Section" && !block.text.join("").trim())
        out.add(t.emptyText);
      if (block.type === "Gallery" && !block.items.some((i) => i.url?.trim()))
        out.add(t.noImage);
      if (block.type === "ActionRow" && !block.components.length)
        out.add(t.noOptions);
      if (block.type === "Container") visit(block.components);
    }
  };
  visit(design.components);

  const all = controls(design.components);
  for (const c of all) {
    if (c.type === "Button") {
      if (!c.label?.trim() && !c.emoji?.trim()) out.add(t.noLabel);
      if (c.style === "Link" && !/^https:\/\/\S+$/.test(c.url ?? ""))
        out.add(t.badLink);
    }
    if (c.type === "StringSelect" && !c.options.length) out.add(t.noOptions);
    if (isBotControl(c)) {
      if (!hasBot && t.needsBot) out.add(t.needsBot);
      if (!(c as { custom_id: string }).custom_id.trim()) out.add(t.noOptions);
    }
  }
  // one menu of ticket actions or kinds; the bot's menus are its own
  if (
    all.filter((c) => c.type === "StringSelect" && c.custom_id.startsWith("zt:"))
      .length > 1
  )
    out.add(t.oneMenu);
  // a panel without an open control is only a message: allowed, see
  // `opensNothing`
  // a menu offers kinds: a server without any has nothing to offer
  if (
    place === "panel" &&
    !kinds.length &&
    all.some((c) => c.type === "StringSelect" && c.custom_id === "zt:open")
  )
    out.add(t.noOptions);
  return [...out];
}

/** A panel with nothing that opens a ticket: a message only */
export const opensNothing = (blocks: ComponentBlock[]) =>
  !controls(blocks).some(
    (c) =>
      (c.type === "Button" && c.custom_id?.startsWith("zt:open")) ||
      (c.type === "StringSelect" && c.custom_id === "zt:open"),
  );

/** The menu of a panel: one option per kind of ticket */
export function kindsMenu(kinds: Kind[], placeholder: string): Component {
  return {
    type: "StringSelect",
    custom_id: "zt:open",
    placeholder,
    options: kinds.slice(0, LIMITS.options).map((kind) => ({
      label: kind.name,
      value: kind.id,
      ...(kind.emoji ? { emoji: kind.emoji } : {}),
      ...(kind.description ? { description: kind.description } : {}),
    })),
  };
}

/** The emoji each ticket action has by default */
export const ACTION_EMOJI: Record<TicketAction, string> = {
  claim: "🙋",
  transcript: "📄",
  close: "🔒",
  remind: "⏰",
  reopen: "🔓",
  delete: "🗑️",
};

/** The menu of a ticket's message: the ticket's own actions */
export function actionsMenu(
  placeholder: string,
  labels: Partial<Record<TicketAction, string>>,
  actions: readonly TicketAction[] = ["claim", "transcript", "close"],
): Component {
  return {
    type: "StringSelect",
    custom_id: "zt:actions",
    placeholder,
    options: actions
      .filter((action) => labels[action])
      .map((action) => ({
        label: labels[action]!,
        value: action,
        emoji: ACTION_EMOJI[action],
      })),
  };
}

/** A design without what the server does not keep (empty fields) */
export function clean(blocks: ComponentBlock[]): ComponentBlock[] {
  const strip = <T extends object>(value: T): T =>
    Object.fromEntries(
      Object.entries(value).filter(
        ([, v]) => v !== undefined && v !== null && v !== "",
      ),
    ) as T;
  const component = (c: Component): Component =>
    c.type === "StringSelect"
      ? strip({ ...c, options: c.options.map((o) => strip(o)) })
      : strip(c);
  return blocks.map((block): ComponentBlock => {
    switch (block.type) {
      case "ActionRow":
        return { ...block, components: block.components.map(component) };
      case "Section":
        return strip({
          ...block,
          text: block.text.filter((t) => t.trim()),
          button: block.button ? component(block.button) : undefined,
          thumbnail: block.thumbnail?.url?.trim()
            ? strip(block.thumbnail)
            : undefined,
        });
      case "Gallery":
        return {
          ...block,
          items: block.items.filter((i) => i.url?.trim()).map((i) => strip(i)),
        };
      case "Container":
        return strip({ ...block, components: clean(block.components) });
      default:
        return block;
    }
  });
}
