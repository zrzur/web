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

/** Where a design goes: what its buttons may do differs */
export type Place = "panel" | "ticket";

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

/** What a button of a design does */
export type ButtonAction =
  | { type: "open"; kind?: string }
  | { type: "link"; url: string }
  | { type: "close" }
  | { type: "claim" }
  | { type: "transcript" };

export const TICKET_ACTIONS = ["close", "claim", "transcript"] as const;

export function actionOf(button: Component): ButtonAction {
  if (button.type !== "Button") return { type: "open" };
  if (button.style === "Link") return { type: "link", url: button.url ?? "" };
  const id = button.custom_id ?? "";
  if (id.startsWith("zt:open:")) return { type: "open", kind: id.slice(8) };
  if (id === "zt:close") return { type: "close" };
  if (id === "zt:claim") return { type: "claim" };
  if (id === "zt:transcript") return { type: "transcript" };
  return { type: "open" };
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
      : `zt:${action.type}`;
  return { ...rest, style, custom_id };
}

/** Values filled in when the message is sent, written as `{name}` */
export const VARIABLES: Record<Place, string[]> = {
  panel: ["server.name"],
  ticket: [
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
  },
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
  }
  if (all.filter((c) => c.type === "StringSelect").length > 1)
    out.add(t.oneMenu);
  if (
    place === "panel" &&
    !all.some(
      (c) =>
        (c.type === "Button" && c.custom_id?.startsWith("zt:open")) ||
        c.type === "StringSelect",
    )
  )
    out.add(t.noOpen);
  // a menu offers kinds: a server without any has nothing to offer
  if (
    place === "panel" &&
    !kinds.length &&
    all.some((c) => c.type === "StringSelect")
  )
    out.add(t.noOptions);
  return [...out];
}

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

/** The menu of a ticket's first message: the ticket's own actions */
export function actionsMenu(
  placeholder: string,
  labels: Record<(typeof TICKET_ACTIONS)[number], string>,
): Component {
  return {
    type: "StringSelect",
    custom_id: "zt:actions",
    placeholder,
    options: [
      { label: labels.claim, value: "claim", emoji: "🙋" },
      { label: labels.transcript, value: "transcript", emoji: "📄" },
      { label: labels.close, value: "close", emoji: "🔒" },
    ],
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
