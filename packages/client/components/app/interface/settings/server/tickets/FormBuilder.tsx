import {
  type Accessor,
  type JSX,
  For,
  Index,
  Match,
  Show,
  Switch,
  createSignal,
  onCleanup,
  untrack,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  Button,
  FloatingSelect,
  MenuItem,
  TextField,
  Toggle,
} from "@revolt/ui";
import {
  createSortList,
  sortListStyles,
} from "@revolt/ui/components/utils/sortList";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { openLocalForm } from "../../../channels/text/interactions/store";
import type { TicketForm } from "./api";
import type { Component, ComponentBlock } from "./design";
import {
  type Field,
  type FieldKind,
  type FileInput,
  type Input,
  type Option,
  KIND_ICONS,
  MAX_BLOCKS,
  MAX_FIELDS,
  MAX_FILES,
  MAX_OPTIONS,
  cleanForm,
  fieldOf,
  formProblems,
  isRequired,
  kindOf,
  maxOptions,
  minOptions,
  options,
  uid,
  withRequired,
} from "./form";

export {
  MAX_FIELDS,
  cleanForm,
  fieldOf,
  formProblems,
  isRequired,
  kindOf,
} from "./form";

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
  /** Fields allowed (tickets: MAX_FIELDS) */
  maxFields?: number;
  /** Fields and words allowed together (tickets: MAX_BLOCKS) */
  maxBlocks?: number;
  /** Blocks are dragged to reorder (by a handle), besides the arrows */
  draggable?: boolean;
  /** The title is set elsewhere (it is the title of what owns the form) */
  hideTitle?: boolean;
  /** Questions answered with pictures or files (applications) */
  allowFiles?: boolean;
}) {
  const { t } = useLingui();

  const allKinds = (): Kind[] => [
    {
      kind: "Short",
      label: t`Short answer`,
      hint: t`One line, such as a name`,
      icon: KIND_ICONS.Short,
    },
    {
      kind: "Paragraph",
      label: t`Long answer`,
      hint: t`Several lines of text`,
      icon: KIND_ICONS.Paragraph,
    },
    {
      kind: "StringSelect",
      label: t`Menu`,
      hint: t`Pick from a list`,
      icon: KIND_ICONS.StringSelect,
    },
    {
      kind: "RadioGroup",
      label: t`One choice`,
      hint: t`One of a few choices`,
      icon: KIND_ICONS.RadioGroup,
    },
    {
      kind: "CheckboxGroup",
      label: t`Several choices`,
      hint: t`Any of a few choices`,
      icon: KIND_ICONS.CheckboxGroup,
    },
    {
      kind: "Checkbox",
      label: t`A checkbox`,
      hint: t`Yes or no`,
      icon: KIND_ICONS.Checkbox,
    },
    {
      kind: "UserSelect",
      label: t`Members`,
      hint: t`Pick members of the server`,
      icon: KIND_ICONS.UserSelect,
    },
    {
      kind: "RoleSelect",
      label: t`Roles`,
      hint: t`Pick roles of the server`,
      icon: KIND_ICONS.RoleSelect,
    },
    {
      kind: "ChannelSelect",
      label: t`Channels`,
      hint: t`Pick channels of the server`,
      icon: KIND_ICONS.ChannelSelect,
    },
    {
      kind: "FileUpload",
      label: t`Pictures and files`,
      hint: t`Pictures, videos or documents`,
      icon: KIND_ICONS.FileUpload,
    },
  ];
  const kinds = () =>
    allKinds().filter((k) => props.allowFiles || k.kind !== "FileUpload");
  const kindInfo = (component: Component) =>
    allKinds().find((k) => k.kind === kindOf(component)) ?? allKinds()[0];
  const choiceWords = () => ({
    first: t`First choice`,
    second: t`Second choice`,
  });

  const maxFields = () => props.maxFields ?? MAX_FIELDS;
  const maxBlocks = () => props.maxBlocks ?? MAX_BLOCKS;
  const blocks = () => props.value.components;
  const fields = () => blocks().filter((b) => b.type === "Field").length;
  const canAddField = () =>
    fields() < maxFields() && blocks().length < maxBlocks();
  const canAddBlock = () => blocks().length < maxBlocks();
  const setBlocks = (components: ComponentBlock[]) =>
    props.onChange({ ...props.value, components });
  const setBlock = (index: number, block: ComponentBlock) =>
    setBlocks(blocks().map((b, i) => (i === index ? block : b)));

  // one card open at a time, the others say in a line what they ask; a
  // form opens its first unnamed question
  const firstUnnamed = () =>
    blocks().findIndex((b) => b.type === "Field" && !b.label.trim());
  const [opened, setOpened] = createSignal<number | undefined>(
    untrack(() => (firstUnnamed() >= 0 ? firstUnnamed() : undefined)),
  );
  const [adding, setAdding] = createSignal(false);

  const moveTo = (from: number, to: number) => {
    const list = [...blocks()];
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    setBlocks(list);
    // the open card stays open where it went
    const at = opened();
    if (at === undefined) return;
    if (at === from) setOpened(to);
    else if (from < at && to >= at) setOpened(at - 1);
    else if (from > at && to <= at) setOpened(at + 1);
  };
  const move = (index: number, by: number) => moveTo(index, index + by);

  function add(block: ComponentBlock) {
    setBlocks([...blocks(), block]);
    setOpened(blocks().length - 1);
    setAdding(false);
  }
  function addKind(kind: FieldKind) {
    add({
      type: "Field",
      label: "",
      component: fieldOf(kind, undefined, choiceWords()),
    } as ComponentBlock);
  }
  function duplicate(index: number) {
    const block = blocks()[index];
    const copy =
      block.type === "Field"
        ? ({
            ...block,
            component: { ...block.component, custom_id: `field-${uid()}` },
          } as ComponentBlock)
        : { ...block };
    const list = [...blocks()];
    list.splice(index + 1, 0, copy);
    setBlocks(list);
    setOpened(index + 1);
  }
  function remove(index: number) {
    setBlocks(blocks().filter((_, i) => i !== index));
    const at = opened();
    if (at === index) setOpened(undefined);
    else if (at !== undefined && at > index) setOpened(at - 1);
  }

  // the same hand as the channel list and the roles: a card is held by its
  // head (the rest of it is fields), the others glide aside
  const sort = createSortList({
    onMove: moveTo,
    enabled: () => !props.disabled,
    handle: "[data-sort-handle]",
  });
  onCleanup(() => sort.dispose());

  const issues = () =>
    formProblems(props.value, {
      title: t`The form needs a title.`,
      label: t`Every field needs a question.`,
      options: t`Every choice needs words and a value of its own.`,
      none: t`Add at least one field.`,
      range: t`A field asks for more than it offers, or its least is above its most.`,
    });

  /** What a closed card says under its question */
  const summary = (block: ComponentBlock) => {
    if (block.type !== "Field") return "";
    const c = block.component;
    const parts = [kindInfo(c).label];
    const count = options(c).length;
    if (count)
      parts.push(t`${plural(count, { one: "# choice", other: "# choices" })}`);
    if (c.type === "TextInput" && c.max_length)
      parts.push(t`up to ${c.max_length} characters`);
    if (c.type === "FileUpload")
      parts.push(
        t`${plural(c.max_values ?? 1, { one: "up to # file", other: "up to # files" })}`,
      );
    if (c.type !== "Checkbox")
      parts.push(isRequired(c) ? t`Required` : t`Optional`);
    return parts.join(" · ");
  };

  /** The place of a field among the fields (words are not counted) */
  const questionNumber = (index: number) =>
    blocks()
      .slice(0, index + 1)
      .filter((b) => b.type === "Field").length;

  const renderCard = (
    block: Accessor<ComponentBlock>,
    index: number,
    handle?: JSX.Element,
  ) => {
    const isOpen = () => opened() === index;
    const isField = () => block().type === "Field";
    const field = () => block() as Field;
    const icon = (): IconName =>
      isField() ? kindInfo(field().component).icon : "text-aa";
    const title = () =>
      isField()
        ? field().label.trim()
        : ((block() as Extract<ComponentBlock, { type: "Text" }>).content
            .trim()
            .split("\n")[0] ?? "");
    return (
      <Card
        data-sort-item={handle ? "" : undefined}
        data-open={isOpen() ? "" : undefined}
        data-testid="form-card"
      >
        <Head data-sort-handle={handle ? "" : undefined}>
          {handle}
          <KindTile data-text={isField() ? undefined : ""}>
            <Icon name={icon()} size={18} />
          </KindTile>
          <HeadText
            type="button"
            aria-expanded={isOpen()}
            data-testid="form-card-toggle"
            onClick={() => setOpened(isOpen() ? undefined : index)}
          >
            <Show
              when={isOpen()}
              fallback={
                <>
                  <strong dir="auto" data-empty={title() ? undefined : ""}>
                    {title() ||
                      (isField() ? t`Untitled question` : t`Empty words`)}
                  </strong>
                  <small>
                    {isField() ? summary(block()) : t`Words above the fields`}
                  </small>
                </>
              }
            >
              <strong>
                <Show
                  when={isField()}
                  fallback={<Trans>Words above the fields</Trans>}
                >
                  {t`Question ${questionNumber(index)}`}
                </Show>
              </strong>
            </Show>
          </HeadText>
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
              aria-label={t`Duplicate`}
              title={t`Duplicate`}
              disabled={
                props.disabled || (isField() ? !canAddField() : !canAddBlock())
              }
              onClick={() => duplicate(index)}
            >
              <Icon name="copy" size={16} />
            </Tool>
            <Tool
              type="button"
              data-danger=""
              aria-label={t`Remove`}
              title={t`Remove`}
              disabled={props.disabled}
              onClick={() => remove(index)}
            >
              <Icon name="trash" size={16} />
            </Tool>
          </Tools>
        </Head>
        <Show when={isOpen()}>
          <Body>
            <Switch>
              <Match
                when={
                  block().type === "Text" &&
                  (block() as Extract<ComponentBlock, { type: "Text" }>)
                }
              >
                {(text) => (
                  <TextField
                    aria-label={t`Words above the fields`}
                    autosize
                    min-rows={2}
                    maxlength={1000}
                    disabled={props.disabled}
                    value={text().content}
                    dir="auto"
                    onInput={(e) =>
                      setBlock(index, {
                        type: "Text",
                        content: e.currentTarget.value,
                      })
                    }
                  />
                )}
              </Match>
              <Match when={isField() && field()}>
                {(f) => (
                  <FieldEditor
                    field={f()}
                    kinds={kinds()}
                    disabled={props.disabled}
                    choiceWords={choiceWords()}
                    onChange={(next) => setBlock(index, next)}
                  />
                )}
              </Match>
            </Switch>
          </Body>
          <Show
            when={isField() && field().component.type !== "Checkbox" && field()}
          >
            {(f) => (
              <Foot>
                <Line>
                  <span>
                    <Trans>Must be answered</Trans>
                  </span>
                  <Toggle
                    checked={isRequired(f().component)}
                    disabled={props.disabled}
                    onChange={() =>
                      setBlock(index, {
                        ...f(),
                        component: withRequired(
                          f().component as Input,
                          !isRequired(f().component),
                        ),
                      } as ComponentBlock)
                    }
                    aria-label={t`Must be answered`}
                  />
                </Line>
              </Foot>
            )}
          </Show>
        </Show>
      </Card>
    );
  };

  /** A card in a list that never moves */
  const renderStill = (block: Accessor<ComponentBlock>, index: number) =>
    renderCard(block, index);

  /** A card that can be moved: held by its head, a grip at its start */
  const renderMovable = (block: Accessor<ComponentBlock>, index: number) =>
    renderCard(
      block,
      index,
      <Handle title={t`Drag to reorder`} aria-hidden="true">
        <Icon name="dots-six-vertical" size={16} />
      </Handle>,
    );

  function tryIt() {
    if (!props.channelId) return;
    openLocalForm(
      props.channelId,
      cleanForm(props.value),
      async () => {
        // a try: nothing is sent anywhere
      },
      { trial: true },
    );
  }

  return (
    <Builder>
      <Show when={!props.hideTitle}>
        <TextField
          label={t`Title of the form`}
          maxlength={45}
          disabled={props.disabled}
          value={props.value.title}
          placeholder={t`Tell us more`}
          onInput={(e) =>
            props.onChange({ ...props.value, title: e.currentTarget.value })
          }
        />
      </Show>

      <Show
        when={props.draggable}
        fallback={
          <Cards data-testid="form-blocks">
            <Index each={blocks()}>{renderStill}</Index>
          </Cards>
        }
      >
        <Cards
          ref={(el) => onCleanup(sort.listen(el))}
          class={sortListStyles}
          data-testid="form-blocks"
        >
          <Index each={blocks()}>{renderMovable}</Index>
        </Cards>
      </Show>

      <Show when={canAddBlock() && !props.disabled}>
        <Show
          when={adding()}
          fallback={
            <AddButton
              type="button"
              data-testid="add-question"
              onClick={() => setAdding(true)}
            >
              <Icon name="plus" size={18} />
              <Trans>Add a question</Trans>
            </AddButton>
          }
        >
          <AddPanel role="group" aria-label={t`Add a question`}>
            <AddHead>
              <strong>
                <Trans>Add a question</Trans>
              </strong>
              <Tool
                type="button"
                aria-label={t`Close`}
                title={t`Close`}
                onClick={() => setAdding(false)}
              >
                <Icon name="x" size={16} />
              </Tool>
            </AddHead>
            <KindGrid>
              <For each={kinds()}>
                {(k) => (
                  <KindChoice
                    type="button"
                    disabled={!canAddField()}
                    data-kind={k.kind}
                    onClick={() => addKind(k.kind)}
                  >
                    <KindTile>
                      <Icon name={k.icon} size={18} />
                    </KindTile>
                    <span>
                      <strong>{k.label}</strong>
                      <small>{k.hint}</small>
                    </span>
                  </KindChoice>
                )}
              </For>
              <KindChoice
                type="button"
                data-kind="Text"
                onClick={() => add({ type: "Text", content: "" })}
              >
                <KindTile data-text="">
                  <Icon name="text-aa" size={18} />
                </KindTile>
                <span>
                  <strong>
                    <Trans>Words</Trans>
                  </strong>
                  <small>
                    <Trans>Text between the questions</Trans>
                  </small>
                </span>
              </KindChoice>
            </KindGrid>
          </AddPanel>
        </Show>
      </Show>

      <MeterRow>
        <Meter data-testid="form-meter">
          <span>{t`${fields()} of ${maxFields()} questions`}</span>
          <Bar
            style={{
              "--fill": `${Math.min(100, (fields() / maxFields()) * 100)}%`,
            }}
            data-full={fields() >= maxFields() ? "" : undefined}
          />
        </Meter>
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
      </MeterRow>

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

type Kind = { kind: FieldKind; label: string; hint: string; icon: IconName };

function FieldEditor(props: {
  field: Field;
  kinds: Kind[];
  disabled?: boolean;
  choiceWords: { first: string; second: string };
  onChange: (field: Field) => void;
}) {
  const { t } = useLingui();
  const c = () => props.field.component as Input;
  const set = (change: Partial<Field>) =>
    props.onChange({ ...props.field, ...change });
  const setC = (component: Input) => set({ component });
  const list = () => options(c());
  const setOptions = (next: Option[]) =>
    setC({ ...c(), options: next } as Input);
  const counts = (from: number, to: number) =>
    Array.from({ length: to + 1 - from }, (_, i) => i + from);
  const isText = () => c().type === "TextInput";
  const hasOptions = () =>
    ["StringSelect", "RadioGroup", "CheckboxGroup"].includes(c().type);
  const hasCounts = () =>
    [
      "StringSelect",
      "CheckboxGroup",
      "UserSelect",
      "RoleSelect",
      "ChannelSelect",
      "MentionableSelect",
    ].includes(c().type);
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
            data-testid="field-kind"
            value={kindOf(c())}
            disabled={props.disabled}
            onChange={(e) =>
              setC(
                fieldOf(
                  e.currentTarget.value as FieldKind,
                  c(),
                  props.choiceWords,
                ),
              )
            }
          >
            <For each={props.kinds}>
              {(k) => <MenuItem value={k.kind}>{k.label}</MenuItem>}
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
        onInput={(e) =>
          set({ description: e.currentTarget.value || undefined })
        }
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
                onInput={(e) =>
                  setC({
                    ...input(),
                    placeholder: e.currentTarget.value || undefined,
                  })
                }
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
                    const n = Math.max(
                      0,
                      Math.min(4000, Number(e.currentTarget.value) || 0),
                    );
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
                    const n = Math.max(
                      1,
                      Math.min(4000, Number(e.currentTarget.value) || 4000),
                    );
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
                        j === i
                          ? {
                              ...o,
                              emoji: e.currentTarget.value.trim() || undefined,
                            }
                          : o,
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
                disabled={props.disabled || list().length <= minOptions(c())}
                onClick={() => {
                  const next = list().filter((_, j) => j !== i);
                  const r = c() as { min_values?: number; max_values?: number };
                  // the least and most never ask for more than is left
                  setC({
                    ...c(),
                    options: next,
                    ...(r.max_values !== undefined
                      ? { max_values: Math.min(r.max_values, next.length) }
                      : {}),
                    ...(r.min_values !== undefined
                      ? { min_values: Math.min(r.min_values, next.length) }
                      : {}),
                  } as Input);
                }}
              >
                <Icon name="x" size={16} />
              </Tool>
            </OptionRow>
          )}
        </Index>
        <Show when={list().length < maxOptions(c())}>
          <div>
            <Button
              size="sm"
              variant="text"
              isDisabled={props.disabled}
              onPress={() => {
                const next = [
                  ...list(),
                  {
                    label: t`Choice ${list().length + 1}`,
                    value: `choice-${uid()}`,
                  },
                ];
                const most = (c() as { max_values?: number }).max_values;
                // "several choices" that allowed every one still does
                setC({
                  ...c(),
                  options: next,
                  ...(c().type === "CheckboxGroup" && most === list().length
                    ? { max_values: next.length }
                    : {}),
                } as Input);
              }}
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
                setC({
                  ...c(),
                  min_values: Number(e.currentTarget.value),
                } as Input)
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
                setC({
                  ...c(),
                  max_values: Number(e.currentTarget.value),
                } as Input)
              }
            >
              <For each={counts(1, most())}>
                {(n) => <MenuItem value={String(n)}>{String(n)}</MenuItem>}
              </For>
            </FloatingSelect>
          </div>
        </Pair>
      </Show>

      <Show when={c().type === "Checkbox"}>
        <Line>
          <span>
            <Trans>Ticked at first</Trans>
          </span>
          <Toggle
            checked={!!(c() as { default?: boolean }).default}
            disabled={props.disabled}
            onChange={() =>
              setC({
                ...c(),
                default: !(c() as { default?: boolean }).default,
              } as Input)
            }
            aria-label={t`Ticked at first`}
          />
        </Line>
      </Show>

      <Show when={c().type === "FileUpload" && (c() as FileInput)}>
        {(file) => {
          const types = () => file().file_types ?? [];
          const toggle = (kind: string) => {
            const next = types().includes(kind)
              ? types().filter((k) => k !== kind)
              : [...types(), kind];
            setC({ ...file(), file_types: next } as Input);
          };
          const fileKinds: [string, string, IconName][] = [
            ["image", t`Pictures`, "image"],
            ["video", t`Videos`, "video-camera"],
            [
              "audio",
              t({ message: "Sound", context: "file kind" }),
              "music-note",
            ],
            [".pdf", "PDF", "file-text"],
          ];
          return (
            <>
              <div>
                <Label>
                  <Trans>Accepted files</Trans>
                </Label>
                <Chips role="group" aria-label={t`Accepted files`}>
                  <For each={fileKinds}>
                    {([kind, label, icon]) => (
                      <Chip
                        type="button"
                        aria-pressed={types().includes(kind)}
                        disabled={props.disabled}
                        onClick={() => toggle(kind)}
                      >
                        <Icon name={icon} size={16} />
                        {label}
                      </Chip>
                    )}
                  </For>
                  <Chip
                    type="button"
                    aria-pressed={!types().length}
                    disabled={props.disabled}
                    onClick={() => setC({ ...file(), file_types: [] } as Input)}
                  >
                    <Icon name="file" size={16} />
                    <Trans>Any file</Trans>
                  </Chip>
                </Chips>
              </div>
              <Pair>
                <div>
                  <Label>
                    <Trans>Files at most</Trans>
                  </Label>
                  <FloatingSelect
                    aria-label={t`Files at most`}
                    value={String(file().max_values ?? 1)}
                    disabled={props.disabled}
                    onChange={(e) => {
                      const most = Number(e.currentTarget.value);
                      setC({
                        ...file(),
                        max_values: most,
                        min_values: Math.min(file().min_values ?? 1, most),
                      } as Input);
                    }}
                  >
                    <For each={counts(1, MAX_FILES)}>
                      {(n) => (
                        <MenuItem value={String(n)}>{String(n)}</MenuItem>
                      )}
                    </For>
                  </FloatingSelect>
                </div>
              </Pair>
            </>
          );
        }}
      </Show>
    </Stack>
  );
}

const Builder = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px" },
});

/** The cards when they can be moved: the same gap as the builder's */
const Cards = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    // the head holds the card: the grip, the icon and the name
    "& [data-sort-handle]": { cursor: "grab", touchAction: "pan-y" },
    "& [data-sort-handle] button": { cursor: "pointer" },
  },
});

const Handle = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "24px",
    height: "24px",
    color: "var(--z-icon-muted)",
    "--z-icon-color": "currentColor",
  },
});

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    padding: "10px 12px",
    borderRadius: "12px",
    border: "1px solid var(--z-border-subtle)",
    background: "color-mix(in srgb, var(--z-fg-primary) 3%, transparent)",
    transition: "border-color 120ms ease, background-color 120ms ease",
    _motionReduce: { transition: "none" },
    "&[data-open]": {
      borderColor: "color-mix(in srgb, var(--z-accent) 45%, transparent)",
      background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
    },
  },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minHeight: "40px",
    color: "var(--z-fg-primary)",
  },
});

/** The kind of a question, as a small tile: the same in the card and the list */
const KindTile = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: "32px",
    height: "32px",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
    color: "var(--z-accent)",
    "--z-icon-color": "currentColor",
    "&[data-text]": {
      background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
      color: "var(--z-fg-secondary)",
    },
  },
});

/** The question and what it asks for: opens and closes the card */
const HeadText = styled("button", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "2px",
    padding: "2px 0",
    border: "none",
    background: "none",
    color: "inherit",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    borderRadius: "6px",
    "& > strong": {
      maxWidth: "100%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "14px",
      fontWeight: 600,
      lineHeight: "20px",
    },
    "& > strong[data-empty]": { color: "var(--z-fg-muted)", fontWeight: 500 },
    "& > small": {
      maxWidth: "100%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "12px",
      lineHeight: "16px",
      color: "var(--z-fg-secondary)",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const Body = styled("div", {
  base: {
    marginTop: "10px",
    paddingTop: "14px",
    borderTop: "1px solid var(--z-border-subtle)",
  },
});

const Foot = styled("div", {
  base: {
    display: "flex",
    justifyContent: "flex-end",
    marginTop: "14px",
    paddingTop: "10px",
    borderTop: "1px solid var(--z-border-subtle)",
  },
});

const AddButton = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    minHeight: "48px",
    border:
      "1.5px dashed color-mix(in srgb, var(--z-fg-primary) 18%, transparent)",
    borderRadius: "12px",
    background: "none",
    color: "var(--z-fg-secondary)",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    transition:
      "border-color 120ms ease, color 120ms ease, background-color 120ms ease",
    _hover: {
      borderColor: "color-mix(in srgb, var(--z-accent) 60%, transparent)",
      color: "var(--z-fg-primary)",
      background: "color-mix(in srgb, var(--z-accent) 6%, transparent)",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    _motionReduce: { transition: "none" },
  },
});

const AddPanel = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "12px",
    borderRadius: "12px",
    border: "1px solid color-mix(in srgb, var(--z-accent) 45%, transparent)",
    background: "color-mix(in srgb, var(--z-fg-primary) 3%, transparent)",
  },
});

const AddHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    fontSize: "14px",
    color: "var(--z-fg-primary)",
  },
});

const KindGrid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
    gap: "8px",
  },
});

const KindChoice = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minWidth: 0,
    padding: "10px",
    borderRadius: "10px",
    border: "1px solid var(--z-border-subtle)",
    background: "none",
    color: "var(--z-fg-primary)",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    "& > span": {
      display: "flex",
      flexDirection: "column",
      gap: "1px",
      minWidth: 0,
    },
    "& strong": { fontSize: "13px", fontWeight: 600, lineHeight: "18px" },
    "& small": {
      fontSize: "12px",
      lineHeight: "16px",
      color: "var(--z-fg-secondary)",
    },
    _hover: {
      background: "var(--z-nav-hover)",
      borderColor: "color-mix(in srgb, var(--z-accent) 40%, transparent)",
    },
    _disabled: { opacity: 0.45, cursor: "default", pointerEvents: "none" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "1px",
    },
  },
});

const Chips = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "6px" },
});

const Chip = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "32px",
    paddingInline: "12px",
    borderRadius: "999px",
    border: "1px solid var(--z-border-subtle)",
    background: "none",
    color: "var(--z-fg-secondary)",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 500,
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { color: "var(--z-fg-primary)", background: "var(--z-nav-hover)" },
    "&[aria-pressed=true]": {
      color: "var(--z-fg-primary)",
      borderColor: "color-mix(in srgb, var(--z-accent) 55%, transparent)",
      background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
    },
    _disabled: { opacity: 0.5, cursor: "default" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "1px",
    },
    _phone: { minHeight: "40px" },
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
    // a menu as tall as the text box beside it
    "& [aria-haspopup=menu]": { minHeight: "44px" },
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
    gap: "12px",
    fontSize: "14px",
    color: "var(--z-fg-primary)",
  },
});

const MeterRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "12px",
  },
});

const Meter = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    minWidth: "160px",
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
  },
});

/** How full the form is */
const Bar = styled("span", {
  base: {
    position: "relative",
    display: "block",
    height: "4px",
    borderRadius: "2px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--z-fg-primary) 9%, transparent)",
    "&::after": {
      content: "''",
      position: "absolute",
      insetBlock: 0,
      insetInlineStart: 0,
      width: "var(--fill)",
      borderRadius: "inherit",
      background: "var(--z-accent)",
      transition: "width 200ms ease",
    },
    "&[data-full]::after": { background: "var(--z-warning, #F0B232)" },
  },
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
