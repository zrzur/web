import { For, Index, Match, Show, Switch } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  Button,
  FloatingSelect,
  MenuItem,
  TextField,
  Toggle,
} from "@revolt/ui";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { openLocalForm } from "../../../channels/text/interactions/store";
import type { TicketForm } from "./api";
import type { Component, ComponentBlock } from "./design";

/** A form holds at most this many fields and blocks (the server's limits) */
export const MAX_FIELDS = 5;
const MAX_BLOCKS = 10;
const MAX_OPTIONS = 25;

type Field = Extract<ComponentBlock, { type: "Field" }>;
type Input = Exclude<Component, { type: "Button" | "FileUpload" }>;
type Option = { label: string; value: string; description?: string; emoji?: string };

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
  | "ChannelSelect";

export function kindOf(component: Component): FieldKind {
  if (component.type === "TextInput")
    return component.style === "Paragraph" ? "Paragraph" : "Short";
  return component.type as FieldKind;
}

const options = (c: Component): Option[] =>
  "options" in c && Array.isArray(c.options) ? (c.options as Option[]) : [];

const uid = () => Math.random().toString(36).slice(2, 8);

/** A field of this kind, keeping what can be kept of the one before */
export function fieldOf(kind: FieldKind, before?: Input, words?: { first: string; second: string }): Input {
  const custom_id = before?.custom_id ?? `field-${uid()}`;
  const kept = before ? options(before) : [];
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
      return { type: "StringSelect", custom_id, options: choices, min_values: 1, max_values: 1 } as Input;
    case "RadioGroup":
      return { type: "RadioGroup", custom_id, options: choices, required: true } as Input;
    case "CheckboxGroup":
      return { type: "CheckboxGroup", custom_id, options: choices, required: false } as Input;
    case "Checkbox":
      return { type: "Checkbox", custom_id } as Input;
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
      return c.required ?? true;
    case "Checkbox":
      return false;
    default:
      return "min_values" in c ? (c.min_values ?? 1) > 0 : false;
  }
}

function withRequired(c: Input, required: boolean): Input {
  switch (c.type) {
    case "TextInput":
    case "RadioGroup":
    case "CheckboxGroup":
      return { ...c, required } as Input;
    case "Checkbox":
      return c;
    default:
      return {
        ...c,
        min_values: required ? Math.max(1, (c as { min_values?: number }).min_values ?? 1) : 0,
      } as Input;
  }
}

/** What stops the form from being saved, or nothing */
export function formProblems(
  form: TicketForm,
  t: { title: string; label: string; options: string; none: string },
): string[] {
  const out = new Set<string>();
  const fields = form.components.filter((b): b is Field => b.type === "Field");
  if (!form.title.trim()) out.add(t.title);
  if (!fields.length) out.add(t.none);
  for (const field of fields) {
    if (!field.label.trim()) out.add(t.label);
    const list = options(field.component);
    if (
      ["StringSelect", "RadioGroup", "CheckboxGroup"].includes(field.component.type) &&
      (!list.length ||
        list.some((o) => !o.label.trim() || !o.value.trim()) ||
        new Set(list.map((o) => o.value)).size !== list.length)
    )
      out.add(t.options);
  }
  return [...out];
}

/** A form without empty words, as the server keeps it */
export function cleanForm(form: TicketForm): TicketForm {
  return {
    custom_id: "zt:form",
    title: form.title.trim(),
    components: form.components.map((block) => {
      if (block.type !== "Field") return block;
      const component = { ...block.component } as Record<string, unknown>;
      for (const key of Object.keys(component))
        if (component[key] === "" || component[key] === undefined) delete component[key];
      return {
        type: "Field",
        label: block.label.trim(),
        ...(block.description?.trim() ? { description: block.description.trim() } : {}),
        component: component as Component,
      } as ComponentBlock;
    }),
  };
}

/**
 * The form a member fills in when opening a ticket: the owner picks every
 * field (short or long text, a menu, one or several choices, a checkbox,
 * members, roles, channels), its words, whether it must be answered and its
 * limits, and tries it as members will see it.
 */
export function FormBuilder(props: {
  value: TicketForm;
  onChange: (form: TicketForm) => void;
  disabled?: boolean;
  /** A channel the preview form can be shown over */
  channelId?: string;
}) {
  const { t } = useLingui();

  const kinds = (): [FieldKind, string, IconName][] => [
    ["Short", t`Short answer`, "text-t"],
    ["Paragraph", t`Long answer`, "file-text"],
    ["StringSelect", t`Menu`, "list-bullets"],
    ["RadioGroup", t`One choice`, "radio-button"],
    ["CheckboxGroup", t`Several choices`, "check-square"],
    ["Checkbox", t`A checkbox`, "check-square"],
    ["UserSelect", t`Members`, "user"],
    ["RoleSelect", t`Roles`, "shield"],
    ["ChannelSelect", t`Channels`, "hash"],
  ];
  const choiceWords = () => ({ first: t`First choice`, second: t`Second choice` });

  const blocks = () => props.value.components;
  const fields = () => blocks().filter((b) => b.type === "Field").length;
  const setBlocks = (components: ComponentBlock[]) =>
    props.onChange({ ...props.value, components });
  const setBlock = (index: number, block: ComponentBlock) =>
    setBlocks(blocks().map((b, i) => (i === index ? block : b)));
  const move = (index: number, by: number) => {
    const list = [...blocks()];
    const [item] = list.splice(index, 1);
    list.splice(index + by, 0, item);
    setBlocks(list);
  };

  const issues = () =>
    formProblems(props.value, {
      title: t`The form needs a title.`,
      label: t`Every field needs a question.`,
      options: t`Every choice needs words and a value of its own.`,
      none: t`Add at least one field.`,
    });

  function tryIt() {
    if (!props.channelId) return;
    openLocalForm(props.channelId, cleanForm(props.value), async () => {
      // a try: nothing is sent anywhere
    });
  }

  return (
    <Builder>
      <TextField
        label={t`Title of the form`}
        maxlength={45}
        disabled={props.disabled}
        value={props.value.title}
        placeholder={t`Tell us more`}
        onInput={(e) => props.onChange({ ...props.value, title: e.currentTarget.value })}
      />

      <Index each={blocks()}>
        {(block, index) => (
          <Card>
            <Head>
              <Icon
                name={
                  block().type === "Field"
                    ? (kinds().find(
                        ([k]) => k === kindOf((block() as Field).component),
                      )?.[2] ?? "text-t")
                    : "text-aa"
                }
                size={16}
              />
              <strong>
                <Show when={block().type === "Field"} fallback={<Trans>Words above the fields</Trans>}>
                  <Trans>Field {index + 1}</Trans>
                </Show>
              </strong>
              <Tools>
                <Tool
                  type="button"
                  aria-label={t`Move up`}
                  title={t`Move up`}
                  disabled={props.disabled || index === 0}
                  onClick={() => move(index, -1)}
                >
                  <Icon name="caret-up" size={16} />
                </Tool>
                <Tool
                  type="button"
                  aria-label={t`Move down`}
                  title={t`Move down`}
                  disabled={props.disabled || index === blocks().length - 1}
                  onClick={() => move(index, 1)}
                >
                  <Icon name="caret-down" size={16} />
                </Tool>
                <Tool
                  type="button"
                  data-danger=""
                  aria-label={t`Remove`}
                  title={t`Remove`}
                  disabled={props.disabled}
                  onClick={() => setBlocks(blocks().filter((_, i) => i !== index))}
                >
                  <Icon name="trash" size={16} />
                </Tool>
              </Tools>
            </Head>
            <Switch>
              <Match when={block().type === "Text" && (block() as Extract<ComponentBlock, { type: "Text" }>)}>
                {(text) => (
                  <TextField
                    aria-label={t`Words above the fields`}
                    autosize
                    min-rows={2}
                    maxlength={1000}
                    disabled={props.disabled}
                    value={text().content}
                    onInput={(e) => setBlock(index, { type: "Text", content: e.currentTarget.value })}
                  />
                )}
              </Match>
              <Match when={block().type === "Field" && (block() as Field)}>
                {(field) => (
                  <FieldEditor
                    field={field()}
                    kinds={kinds()}
                    disabled={props.disabled}
                    choiceWords={choiceWords()}
                    onChange={(next) => setBlock(index, next)}
                  />
                )}
              </Match>
            </Switch>
          </Card>
        )}
      </Index>

      <AddRow>
        <Show when={fields() < MAX_FIELDS && blocks().length < MAX_BLOCKS}>
          <FloatingSelect
            aria-label={t`Add a field`}
            value=""
            disabled={props.disabled}
            onChange={(e) => {
              const kind = e.currentTarget.value as FieldKind;
              if (!kind) return;
              setBlocks([
                ...blocks(),
                {
                  type: "Field",
                  label: "",
                  component: fieldOf(kind, undefined, choiceWords()),
                } as ComponentBlock,
              ]);
            }}
          >
            <MenuItem value="">{t`Add a field…`}</MenuItem>
            <For each={kinds()}>
              {([kind, label]) => <MenuItem value={kind}>{label}</MenuItem>}
            </For>
          </FloatingSelect>
        </Show>
        <Show when={blocks().length < MAX_BLOCKS}>
          <Button
            size="sm"
            variant="text"
            isDisabled={props.disabled}
            onPress={() => setBlocks([...blocks(), { type: "Text", content: "" }])}
          >
            <Trans>Add words</Trans>
          </Button>
        </Show>
        <Show when={props.channelId}>
          <Button
            size="sm"
            variant="tonal"
            isDisabled={!!issues().length}
            data-testid="form-try"
            onPress={tryIt}
          >
            <Trans>Try the form</Trans>
          </Button>
        </Show>
      </AddRow>
      <Meter>{t`${fields()} of ${MAX_FIELDS} fields`}</Meter>

      <Show when={issues().length}>
        <Issues role="status">
          <For each={issues()}>
            {(issue) => (
              <li>
                <Icon name="warning-circle" size={16} />
                {issue}
              </li>
            )}
          </For>
        </Issues>
      </Show>
    </Builder>
  );
}

function FieldEditor(props: {
  field: Field;
  kinds: [FieldKind, string, IconName][];
  disabled?: boolean;
  choiceWords: { first: string; second: string };
  onChange: (field: Field) => void;
}) {
  const { t } = useLingui();
  const c = () => props.field.component as Input;
  const set = (change: Partial<Field>) => props.onChange({ ...props.field, ...change });
  const setC = (component: Input) => set({ component });
  const list = () => options(c());
  const setOptions = (next: Option[]) => setC({ ...c(), options: next } as Input);
  const counts = (from: number, to: number) =>
    Array.from({ length: to + 1 - from }, (_, i) => i + from);
  const isText = () => c().type === "TextInput";
  const hasOptions = () => ["StringSelect", "RadioGroup", "CheckboxGroup"].includes(c().type);
  const hasCounts = () =>
    ["StringSelect", "CheckboxGroup", "UserSelect", "RoleSelect", "ChannelSelect", "MentionableSelect"].includes(
      c().type,
    );
  const most = () => (hasOptions() ? Math.max(1, list().length) : MAX_OPTIONS);

  return (
    <Stack>
      <Pair>
        <TextField
          label={t`Question`}
          maxlength={45}
          disabled={props.disabled}
          value={props.field.label}
          placeholder={t`What is your order number?`}
          dir="auto"
          onInput={(e) => set({ label: e.currentTarget.value })}
        />
        <div>
          <Label>
            <Trans>Kind of answer</Trans>
          </Label>
          <FloatingSelect
            aria-label={t`Kind of answer`}
            value={kindOf(c())}
            disabled={props.disabled}
            onChange={(e) => setC(fieldOf(e.currentTarget.value as FieldKind, c(), props.choiceWords))}
          >
            <For each={props.kinds}>
              {([kind, label]) => <MenuItem value={kind}>{label}</MenuItem>}
            </For>
          </FloatingSelect>
        </div>
      </Pair>
      <TextField
        label={t`Help under the question (optional)`}
        maxlength={100}
        disabled={props.disabled}
        value={props.field.description ?? ""}
        dir="auto"
        onInput={(e) => set({ description: e.currentTarget.value || undefined })}
      />

      <Show when={isText()}>
        {(() => {
          const input = () => c() as Extract<Component, { type: "TextInput" }>;
          return (
            <>
              <TextField
                label={t`Grey words in the empty box (optional)`}
                maxlength={100}
                disabled={props.disabled}
                value={input().placeholder ?? ""}
                dir="auto"
                onInput={(e) => setC({ ...input(), placeholder: e.currentTarget.value || undefined })}
              />
              <Pair>
                <TextField
                  label={t`At least (characters)`}
                  type="number"
                  min={0}
                  max={4000}
                  disabled={props.disabled}
                  value={String(input().min_length ?? 0)}
                  onInput={(e) => {
                    const n = Math.max(0, Math.min(4000, Number(e.currentTarget.value) || 0));
                    setC({ ...input(), min_length: n || undefined });
                  }}
                />
                <TextField
                  label={t`At most (characters)`}
                  type="number"
                  min={1}
                  max={4000}
                  disabled={props.disabled}
                  value={String(input().max_length ?? 4000)}
                  onInput={(e) => {
                    const n = Math.max(1, Math.min(4000, Number(e.currentTarget.value) || 4000));
                    setC({ ...input(), max_length: n });
                  }}
                />
              </Pair>
            </>
          );
        })()}
      </Show>

      <Show when={hasOptions()}>
        <Label>
          <Trans>Choices</Trans>
        </Label>
        <Index each={list()}>
          {(option, i) => (
            <OptionRow>
              <EmojiBox>
                <TextField
                  aria-label={t`Emoji`}
                  maxlength={32}
                  placeholder="🙂"
                  disabled={props.disabled}
                  value={option().emoji ?? ""}
                  onInput={(e) =>
                    setOptions(
                      list().map((o, j) =>
                        j === i ? { ...o, emoji: e.currentTarget.value.trim() || undefined } : o,
                      ),
                    )
                  }
                />
              </EmojiBox>
              <TextField
                aria-label={t`Choice ${i + 1}`}
                maxlength={100}
                disabled={props.disabled}
                value={option().label}
                dir="auto"
                onInput={(e) => {
                  const label = e.currentTarget.value;
                  setOptions(
                    list().map((o, j) =>
                      j === i
                        ? {
                            ...o,
                            label,
                            // the value follows the words until it is its own
                            value:
                              o.value.startsWith("choice-") || ["first", "second"].includes(o.value)
                                ? `choice-${i + 1}`
                                : o.value,
                          }
                        : o,
                    ),
                  );
                }}
              />
              <Tool
                type="button"
                data-danger=""
                aria-label={t`Remove`}
                title={t`Remove`}
                disabled={props.disabled || list().length === 1}
                onClick={() => setOptions(list().filter((_, j) => j !== i))}
              >
                <Icon name="x" size={16} />
              </Tool>
            </OptionRow>
          )}
        </Index>
        <Show when={list().length < MAX_OPTIONS}>
          <div>
            <Button
              size="sm"
              variant="text"
              isDisabled={props.disabled}
              onPress={() =>
                setOptions([
                  ...list(),
                  { label: t`Choice ${list().length + 1}`, value: `choice-${list().length + 1}-${uid()}` },
                ])
              }
            >
              <Trans>Add a choice</Trans>
            </Button>
          </div>
        </Show>
      </Show>

      <Show when={hasCounts()}>
        <Pair>
          <div>
            <Label>
              <Trans>Least to choose</Trans>
            </Label>
            <FloatingSelect
              aria-label={t`Least to choose`}
              value={String((c() as { min_values?: number }).min_values ?? 1)}
              disabled={props.disabled}
              onChange={(e) =>
                setC({ ...c(), min_values: Number(e.currentTarget.value) } as Input)
              }
            >
              <For each={counts(0, most())}>
                {(n) => <MenuItem value={String(n)}>{String(n)}</MenuItem>}
              </For>
            </FloatingSelect>
          </div>
          <div>
            <Label>
              <Trans>Most to choose</Trans>
            </Label>
            <FloatingSelect
              aria-label={t`Most to choose`}
              value={String((c() as { max_values?: number }).max_values ?? 1)}
              disabled={props.disabled}
              onChange={(e) =>
                setC({ ...c(), max_values: Number(e.currentTarget.value) } as Input)
              }
            >
              <For each={counts(1, most())}>
                {(n) => <MenuItem value={String(n)}>{String(n)}</MenuItem>}
              </For>
            </FloatingSelect>
          </div>
        </Pair>
      </Show>

      <Show
        when={c().type !== "Checkbox"}
        fallback={
          <Line>
            <Toggle
              checked={!!(c() as { default?: boolean }).default}
              disabled={props.disabled}
              onChange={() =>
                setC({ ...c(), default: !(c() as { default?: boolean }).default } as Input)
              }
              aria-label={t`Ticked at first`}
            />
            <span>
              <Trans>Ticked at first</Trans>
            </span>
          </Line>
        }
      >
        <Show when={!hasCounts()}>
          <Line>
            <Toggle
              checked={isRequired(c())}
              disabled={props.disabled}
              onChange={() => setC(withRequired(c(), !isRequired(c())))}
              aria-label={t`Must be answered`}
            />
            <span>
              <Trans>Must be answered</Trans>
            </span>
          </Line>
        </Show>
      </Show>
    </Stack>
  );
}

const Builder = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px" },
});

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "12px",
    borderRadius: "10px",
    border: "1px solid var(--z-border-subtle)",
    background: "color-mix(in srgb, var(--z-fg-primary) 3%, transparent)",
  },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-fg-secondary)",
  },
});

const Tools = styled("div", {
  base: { display: "flex", gap: "2px", marginInlineStart: "auto" },
});

const Tool = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    border: "none",
    borderRadius: "6px",
    background: "none",
    color: "var(--z-fg-muted)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    "&[data-danger]:hover": { color: "var(--z-danger)" },
    _disabled: { opacity: 0.4, cursor: "default" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    _phone: { width: "40px", height: "40px" },
  },
});

const Stack = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "10px" },
});

const Pair = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
    gap: "10px",
    alignItems: "end",
    _phone: { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

const Label = styled("span", {
  base: {
    display: "block",
    marginBottom: "6px",
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--z-fg-secondary)",
  },
});

const OptionRow = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "64px minmax(0, 1fr) auto",
    gap: "8px",
    alignItems: "center",
  },
});

const EmojiBox = styled("div", { base: { width: "64px" } });

const Line = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    fontSize: "14px",
    color: "var(--z-fg-primary)",
  },
});

const AddRow = styled("div", {
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" },
});

const Meter = styled("span", {
  base: { fontSize: "12px", color: "var(--z-fg-secondary)" },
});

const Issues = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    fontSize: "13px",
    color: "var(--z-warning, #F0B232)",
    "& li": { display: "flex", alignItems: "center", gap: "6px" },
    "--z-icon-color": "currentColor",
  },
});
