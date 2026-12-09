/**
 * The rules of a ticket's form, as the server checks them
 * (`validate_modal` in components.rs): kept apart from the builder so they
 * can be tested on their own.
 */
import type { IconName } from "@revolt/ui/icons/Icon";

import type { TicketForm } from "./api";
import type { Component, ComponentBlock } from "./design";

/** A form holds at most this many fields and blocks (the server's limits) */
export const MAX_FIELDS = 5;
export const MAX_BLOCKS = 10;
export const MAX_OPTIONS = 25;
/** One choice or several choices: the server keeps at most this many */
const MAX_GROUP_OPTIONS = 10;

/** The most choices a field of this kind can offer */
export const maxOptions = (c: Component) =>
  c.type === "RadioGroup" || c.type === "CheckboxGroup"
    ? MAX_GROUP_OPTIONS
    : MAX_OPTIONS;
/** The fewest choices: one choice needs two to choose between */
export const minOptions = (c: Component) => (c.type === "RadioGroup" ? 2 : 1);

export type Field = Extract<ComponentBlock, { type: "Field" }>;
export type Input = Exclude<Component, { type: "Button" }>;
/** A file question: pictures, videos, sound or named file types */
export type FileInput = Extract<Component, { type: "FileUpload" }>;

/** The most files one file question takes (the server's limit) */
export const MAX_FILES = 10;
/** The kinds of file a file question can ask for, as the server names them */
export const FILE_KINDS = ["image", "video", "audio", ".pdf"] as const;
export type Option = {
  label: string;
  value: string;
  description?: string;
  emoji?: string;
};

/** The kinds of field a ticket form offers, and how each starts */
export type FieldKind =
  | "Short"
  | "Paragraph"
  | "StringSelect"
  | "RadioGroup"
  | "CheckboxGroup"
  | "Checkbox"
  | "UserSelect"
  | "RoleSelect"
  | "ChannelSelect"
  | "FileUpload";

/** The icon of each kind of field, the same wherever a field is shown */
export const KIND_ICONS: Record<FieldKind, IconName> = {
  Short: "text-t",
  Paragraph: "chat-centered-text",
  StringSelect: "list-bullets",
  RadioGroup: "radio-button",
  CheckboxGroup: "list-checks",
  Checkbox: "check-square",
  UserSelect: "user",
  RoleSelect: "shield",
  ChannelSelect: "hash",
  FileUpload: "image",
};

export function kindOf(component: Component): FieldKind {
  if (component.type === "TextInput")
    return component.style === "Paragraph" ? "Paragraph" : "Short";
  return component.type as FieldKind;
}

export const options = (c: Component): Option[] =>
  "options" in c && Array.isArray(c.options) ? (c.options as Option[]) : [];

export const uid = () => Math.random().toString(36).slice(2, 8);

/** A field of this kind, keeping what can be kept of the one before */
export function fieldOf(
  kind: FieldKind,
  before?: Input,
  words?: { first: string; second: string },
): Input {
  const custom_id = before?.custom_id ?? `field-${uid()}`;
  const kept = before ? options(before).slice(0, MAX_GROUP_OPTIONS) : [];
  const choices: Option[] = kept.length
    ? kept
    : [
        { label: words?.first ?? "1", value: "first" },
        { label: words?.second ?? "2", value: "second" },
      ];
  switch (kind) {
    case "Short":
    case "Paragraph":
      return {
        type: "TextInput",
        custom_id,
        style: kind,
        label: "",
        required: true,
        ...(kind === "Paragraph" ? { max_length: 1000 } : { max_length: 100 }),
      } as Input;
    case "StringSelect":
      return {
        type: "StringSelect",
        custom_id,
        options: choices,
        min_values: 1,
        max_values: 1,
      } as Input;
    case "RadioGroup":
      return {
        type: "RadioGroup",
        custom_id,
        options: choices,
        required: true,
      } as Input;
    case "CheckboxGroup":
      return {
        type: "CheckboxGroup",
        custom_id,
        options: choices,
        // as many ticks as wanted, none needed: said out loud, so the
        // builder shows what the server does
        min_values: 0,
        max_values: choices.length,
        required: false,
      } as Input;
    case "Checkbox":
      return { type: "Checkbox", custom_id } as Input;
    case "FileUpload":
      return {
        type: "FileUpload",
        custom_id,
        required: true,
        min_values: 1,
        max_values: 1,
        file_types: ["image"],
      } as Input;
    default:
      return { type: kind, custom_id, min_values: 1, max_values: 1 } as Input;
  }
}

/** Whether a field must be answered */
export function isRequired(c: Component): boolean {
  switch (c.type) {
    case "TextInput":
    case "RadioGroup":
    case "CheckboxGroup":
    case "FileUpload":
      return c.required ?? true;
    case "Checkbox":
      return false;
    default:
      return "min_values" in c ? (c.min_values ?? 1) > 0 : false;
  }
}

export function withRequired(c: Input, required: boolean): Input {
  switch (c.type) {
    case "TextInput":
    case "RadioGroup":
    case "CheckboxGroup":
      return { ...c, required } as Input;
    case "Checkbox":
      return c;
    case "FileUpload":
      return {
        ...c,
        required,
        min_values: required ? Math.max(1, c.min_values ?? 1) : 0,
      } as Input;
    default:
      return {
        ...c,
        min_values: required
          ? Math.max(1, (c as { min_values?: number }).min_values ?? 1)
          : 0,
      } as Input;
  }
}

/** What stops the form from being saved, or nothing */
export function formProblems(
  form: TicketForm,
  t: {
    title: string;
    label: string;
    options: string;
    none: string;
    /** A least above a most, or more than the field offers */
    range?: string;
  },
): string[] {
  const out = new Set<string>();
  const fields = form.components.filter((b): b is Field => b.type === "Field");
  if (!form.title.trim()) out.add(t.title);
  if (!fields.length) out.add(t.none);
  for (const field of fields) {
    if (!field.label.trim()) out.add(t.label);
    const list = options(field.component);
    if (
      ["StringSelect", "RadioGroup", "CheckboxGroup"].includes(
        field.component.type,
      ) &&
      (!list.length ||
        list.some((o) => !o.label.trim() || !o.value.trim()) ||
        new Set(list.map((o) => o.value)).size !== list.length ||
        list.length < minOptions(field.component) ||
        list.length > maxOptions(field.component))
    )
      out.add(t.options);
    if (t.range && !inRange(field.component)) out.add(t.range);
  }
  return [...out];
}

/** The field's least and most fit together, as the server checks them */
function inRange(c: Component): boolean {
  const n = (v: unknown) => (typeof v === "number" ? v : undefined);
  const r = c as Record<string, unknown>;
  if (c.type === "TextInput") {
    const max = n(r.max_length) ?? 4000;
    const min = n(r.min_length) ?? 0;
    return max >= 1 && max <= 4000 && min <= max;
  }
  if (c.type === "FileUpload") {
    const max = c.max_values ?? 1;
    const min = c.min_values ?? (c.required === false ? 0 : 1);
    return (
      max >= 1 &&
      max <= MAX_FILES &&
      min <= max &&
      !(c.required !== false && min === 0)
    );
  }
  if (c.type === "CheckboxGroup") {
    const offered = options(c).length;
    const min = n(r.min_values) ?? (r.required === false ? 0 : 1);
    const max = n(r.max_values) ?? offered;
    return (
      max >= 1 &&
      min <= max &&
      max <= offered &&
      !(r.required !== false && min === 0)
    );
  }
  if ("min_values" in c || "max_values" in c || c.type === "StringSelect") {
    const min = n(r.min_values) ?? 1;
    const max = n(r.max_values) ?? 1;
    const offered = c.type === "StringSelect" ? options(c).length : 25;
    return max >= 1 && min <= max && max <= offered;
  }
  return true;
}

/** A form without empty words, as the server keeps it */
export function cleanForm(form: TicketForm): TicketForm {
  return {
    custom_id: "zt:form",
    title: form.title.trim(),
    components: form.components
      // empty words are not kept: the server refuses them
      .filter((block) => block.type !== "Text" || block.content.trim())
      .map((block) => {
        if (block.type === "Text")
          return {
            type: "Text",
            content: block.content.trim(),
          } as ComponentBlock;
        if (block.type !== "Field") return block;
        const component = { ...block.component } as Record<string, unknown>;
        for (const key of Object.keys(component))
          if (component[key] === "" || component[key] === undefined)
            delete component[key];
        return {
          type: "Field",
          label: block.label.trim(),
          ...(block.description?.trim()
            ? { description: block.description.trim() }
            : {}),
          component: component as Component,
        } as ComponentBlock;
      }),
  };
}
