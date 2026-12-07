import {
  type Accessor,
  For,
  Index,
  type JSX,
  Match,
  Show,
  Switch,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Markdown } from "@revolt/markdown";
import {
  Avatar,
  Button,
  ColourWell,
  FloatingSelect,
  MenuItem,
  Segmented,
  TextField,
  Toggle,
} from "@revolt/ui";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { MessageComponents } from "../../../channels/text/interactions/MessageComponents";

import {
  type ButtonAction,
  type Component,
  type ComponentBlock,
  type Design,
  type Kind,
  LIMITS,
  type Place,
  VARIABLES,
  ACTION_EMOJI,
  type TicketAction,
  actionOf,
  actionsMenu,
  actionsOf,
  isBotControl,
  opensNothing,
  clean,
  fillBlocks,
  kindsMenu,
  problems,
  sampleValues,
  usage,
  withAction,
} from "./design";
import { templates } from "./templates";

type Button = Extract<Component, { type: "Button" }>;
type Select = Extract<Component, { type: "StringSelect" }>;
/** Any menu: of choices, members, roles, channels or both */
type AnySelect = Extract<
  Component,
  {
    type:
      | "StringSelect"
      | "UserSelect"
      | "RoleSelect"
      | "MentionableSelect"
      | "ChannelSelect";
  }
>;
const SELECTS = [
  "StringSelect",
  "UserSelect",
  "RoleSelect",
  "MentionableSelect",
  "ChannelSelect",
] as const;
const isSelect = (c?: Component): c is AnySelect =>
  !!c && (SELECTS as readonly string[]).includes(c.type);
type BlockKind =
  | "Container"
  | "Text"
  | "Section"
  | "Gallery"
  | "Separator"
  | "Buttons"
  | "Menu"
  | "BotMenu";

/** One text field the variables can be put into: the last one used */
type Target = { el: HTMLInputElement | HTMLTextAreaElement; set: (v: string) => void };

/**
 * The editor of a ticket message: the owner builds it from blocks (cards
 * with a colour, text, a text with a picture or a button beside it,
 * pictures, lines, rows of buttons, a menu) and sees it, as members will,
 * beside the editor. Every word, colour, emoji, button and its place is
 * theirs; the app only keeps it within what a message can hold and what a
 * ticket button can do.
 */
export function MessageStudio(props: {
  place: Place;
  value: Design;
  onChange: (design: Design) => void;
  kinds: Kind[];
  server: Server;
  disabled?: boolean;
  /** Plain text above the blocks can be written (a panel: yes) */
  withContent?: boolean;
  /** The server has a ticket bot: buttons and menus of its own can go to it */
  bot?: boolean;
}) {
  const { t } = useLingui();

  // undo: a step per pause in the typing, not per letter
  const [past, setPast] = createSignal<Design[]>([]);
  const [future, setFuture] = createSignal<Design[]>([]);
  let lastStep = 0;
  function change(next: Design, group = true) {
    const now = Date.now();
    if (!group || now - lastStep > 700) {
      setPast((list) => [...list.slice(-49), props.value]);
      setFuture([]);
    }
    lastStep = now;
    props.onChange(next);
  }
  function undo() {
    const list = past();
    if (!list.length) return;
    setFuture((f) => [props.value, ...f]);
    setPast(list.slice(0, -1));
    lastStep = 0;
    props.onChange(list[list.length - 1]);
  }
  function redo() {
    const [next, ...rest] = future();
    if (!next) return;
    setPast((p) => [...p, props.value]);
    setFuture(rest);
    lastStep = 0;
    props.onChange(next);
  }

  const setBlocks = (components: ComponentBlock[], group = true) =>
    change({ ...props.value, components }, group);

  // variables go where the owner was typing
  let target: Target | undefined;
  const track = (set: (v: string) => void) => ({
    onFocus: (event: FocusEvent) => {
      target = {
        el: event.currentTarget as HTMLInputElement | HTMLTextAreaElement,
        set,
      };
    },
  });
  function insert(name: string) {
    if (!target || !target.el.isConnected) return;
    const { el, set } = target;
    const text = `{${name}}`;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    const value = el.value.slice(0, start) + text + el.value.slice(end);
    set(value);
    queueMicrotask(() => {
      el.focus();
      el.setSelectionRange(start + text.length, start + text.length);
    });
  }

  const words = () => ({
    panelTitle: t`Need help?`,
    panelBody: t`Choose what it is about and a private channel opens between you and our team.`,
    panelPick: t`What is it about?`,
    openButton: t`Open a ticket`,
    welcomeTitle: t`Ticket ${"{ticket.number}"}`,
    welcomeBody: t`Welcome ${"{user}"}! Tell us what you need and the team will answer here.`,
    actionsPick: t`Ticket actions`,
    close: t`Close`,
    claim: t`Take ticket`,
    transcript: t`Save the conversation`,
    deskTitle: t`${"{server.name}"} support`,
    deskFooter: t`Only you and the team see your ticket.`,
    openedBy: t`Opened by ${"{user}"}`,
    remind: t`Remind`,
    reminderBody: t`${"{user}"}, the team is waiting for your answer.`,
    reopen: t`Reopen`,
    delete: t`Delete`,
    closedTitle: t`Ticket closed`,
    closedBy: t`Closed by ${"{closer}"}`,
    reopenedBody: t`${"{staff}"} opened this ticket again.`,
    claimedBody: t`${"{staff}"} took this ticket and will help you.`,
    deletedBody: t`Ticket ${"{ticket.number}"} of ${"{user}"} was deleted by ${"{staff}"}.`,
  });
  /** The words of each ticket action */
  const actionWords = (): Record<TicketAction, string> => ({
    close: t`Close the ticket`,
    claim: t`Take the ticket`,
    transcript: t`Save the conversation`,
    remind: t`Remind the member`,
    reopen: t`Reopen the ticket`,
    delete: t`Delete the ticket`,
  });
  const starts = createMemo(() =>
    templates(props.place, props.kinds, words(), {
      card: t`Card`,
      buttons: t`Card with buttons`,
      menu: t`Card with a menu`,
      plain: t`Plain`,
      desk: t`Help desk`,
    }),
  );

  const used = createMemo(() => usage(props.value.components));
  const issues = createMemo(() =>
    problems(props.value, props.place, props.kinds, {
      empty: t`Add at least one block.`,
      tooMany: t`Too many blocks: at most 40, and 5 rows of buttons or menus.`,
      tooLong: t`Too much text for one message.`,
      noLabel: t`Every button needs words or an emoji.`,
      badLink: t`A link button needs an address starting with https://`,
      emptyText: t`A text block is empty.`,
      noOptions: t`A menu or row of buttons is empty.`,
      noImage: t`A picture block needs at least one picture address.`,
      oneMenu: t`A message holds one menu of ticket actions.`,
      noOpen: "",
      needsBot: t`Buttons and menus of your own need a ticket bot: connect one in Rules.`,
    }, !!props.bot).filter(Boolean),
  );
  /** A panel that opens nothing is a message only: allowed, said */
  const messageOnly = () =>
    props.place === "panel" && opensNothing(props.value.components);

  // the preview: as members will see it, with made-up values filled in
  const client = useClient();
  const sample = () => sampleValues(props.server.name, client().user?.id);
  const preview = createMemo(() =>
    fillBlocks(clean(props.value.components), sample()),
  );

  const kindOptions = (): { value: string; label: string }[] => [
    ...(props.place === "panel"
      ? [{ value: "open", label: t`Open a ticket (member picks)` }]
      : actionsOf(props.place).map((action) => ({
          value: action,
          label: actionWords()[action],
        }))),
    ...(props.place === "panel"
      ? props.kinds.map((kind) => ({
          value: `open:${kind.id}`,
          label: t`Open: ${kind.name || kind.id}`,
        }))
      : []),
    { value: "link", label: t`Open a website` },
    ...(props.bot ? [{ value: "bot", label: t`Send to the ticket bot` }] : []),
  ];

  const newBlock = (kind: BlockKind): ComponentBlock => {
    switch (kind) {
      case "Container":
        return {
          type: "Container",
          accent: "#E0195F",
          components: [{ type: "Text", content: t`Write here` }],
        };
      case "Text":
        return { type: "Text", content: t`Write here` };
      case "Section":
        return { type: "Section", text: [t`Write here`] };
      case "Gallery":
        return { type: "Gallery", items: [{ url: "" }] };
      case "Separator":
        return { type: "Separator", divider: true };
      case "Buttons":
        return { type: "ActionRow", components: [newButton()] };
      case "Menu":
        return {
          type: "ActionRow",
          components: [
            props.place === "panel"
              ? kindsMenu(props.kinds, t`What is it about?`)
              : actionsMenu(
                  t`Ticket actions`,
                  actionWords(),
                  actionsOf(props.place),
                ),
          ],
        };
      case "BotMenu":
        return {
          type: "ActionRow",
          components: [
            {
              type: "StringSelect",
              custom_id: `menu-${Date.now().toString(36)}`,
              placeholder: t`Choose…`,
              options: [{ label: t`First choice`, value: "first" }],
            },
          ],
        };
    }
  };

  const newButton = (): Button => {
    switch (props.place) {
      case "panel":
        return {
          type: "Button",
          style: "Primary",
          label: t`Open a ticket`,
          custom_id: "zt:open",
        };
      case "closed":
        return {
          type: "Button",
          style: "Success",
          label: t`Reopen`,
          emoji: ACTION_EMOJI.reopen,
          custom_id: "zt:reopen",
        };
      case "answers":
      case "deleted":
        return {
          type: "Button",
          style: "Link",
          label: t`Open a website`,
          url: "https://",
        };
      default:
        return {
          type: "Button",
          style: "Danger",
          label: t`Close`,
          emoji: ACTION_EMOJI.close,
          custom_id: "zt:close",
        };
    }
  };

  /** One menu of ticket actions or kinds per message */
  const hasMenu = () =>
    JSON.stringify(props.value.components).includes('"custom_id":"zt:');
  const isOwnMenu = (block: ComponentBlock) =>
    block.type === "ActionRow" &&
    block.components[0]?.type === "StringSelect" &&
    block.components[0].custom_id.startsWith("zt:");

  const blockKinds = (inCard: boolean) =>
    (
      [
        ["Container", t`Card`, "squares-four"],
        ["Text", t`Text block`, "text-t"],
        ["Section", t`Text and picture`, "image"],
        ["Gallery", t`Pictures`, "image"],
        ["Separator", t`Line`, "minus"],
        ["Buttons", t`Buttons`, "radio-button"],
        ["Menu", t`Menu`, "list-bullets"],
        ["BotMenu", t`Bot menu`, "robot"],
      ] as [BlockKind, string, IconName][]
    ).filter(
      ([kind]) =>
        !(inCard && kind === "Container") &&
        !(
          kind === "Menu" &&
          (props.place === "answers" ||
            props.place === "deleted" ||
            (props.value.components.some(function has(b): boolean {
              return isOwnMenu(b) || (b.type === "Container" && b.components.some(has));
            })) ||
            (props.place === "panel" && !props.kinds.length))
        ) &&
        !(kind === "BotMenu" && !props.bot),
    );

  /* ---------- editors ---------- */

  function AddBar(p: { inCard: boolean; onAdd: (block: ComponentBlock) => void }) {
    return (
      <AddRow>
        <AddLabel>
          <Trans>Add</Trans>
        </AddLabel>
        <For each={blockKinds(p.inCard)}>
          {([kind, label, icon]) => (
            <AddChip
              type="button"
              disabled={props.disabled || used().components >= LIMITS.components}
              data-testid={`studio-add-${kind}`}
              onClick={() => p.onAdd(newBlock(kind))}
            >
              <Icon name={icon} size={16} />
              {label}
            </AddChip>
          )}
        </For>
      </AddRow>
    );
  }

  function BlockList(p: {
    blocks: ComponentBlock[];
    onChange: (blocks: ComponentBlock[], group?: boolean) => void;
    inCard: boolean;
  }) {
    const move = (index: number, by: number) => {
      const list = [...p.blocks];
      const [item] = list.splice(index, 1);
      list.splice(index + by, 0, item);
      p.onChange(list, false);
    };
    return (
      <List>
        <Index each={p.blocks}>
          {(block, index) => (
            <BlockCard data-card={block().type === "Container" ? "" : undefined}>
              <BlockHead>
                <Icon name={iconOf(block())} size={16} />
                <BlockName>{nameOf(block())}</BlockName>
                <HeadTools>
                  <Tool
                    type="button"
                    title={t`Move up`}
                    aria-label={t`Move up`}
                    disabled={props.disabled || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <Icon name="caret-up" size={16} />
                  </Tool>
                  <Tool
                    type="button"
                    title={t`Move down`}
                    aria-label={t`Move down`}
                    disabled={props.disabled || index === p.blocks.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <Icon name="caret-down" size={16} />
                  </Tool>
                  <Tool
                    type="button"
                    title={t`Copy`}
                    aria-label={t`Copy`}
                    disabled={
                      props.disabled ||
                      (hasMenu() && JSON.stringify(block()).includes('"custom_id":"zt:actions"')) ||
                      JSON.stringify(block()).includes('"custom_id":"zt:open"}')
                    }
                    onClick={() => {
                      const list = [...p.blocks];
                      list.splice(index + 1, 0, structuredClone(block()));
                      p.onChange(list, false);
                    }}
                  >
                    <Icon name="copy" size={16} />
                  </Tool>
                  <Tool
                    type="button"
                    data-danger=""
                    title={t`Remove`}
                    aria-label={t`Remove`}
                    disabled={props.disabled}
                    onClick={() =>
                      p.onChange(
                        p.blocks.filter((_, i) => i !== index),
                        false,
                      )
                    }
                  >
                    <Icon name="trash" size={16} />
                  </Tool>
                </HeadTools>
              </BlockHead>
              <BlockEditor
                block={block}
                inCard={p.inCard}
                onChange={(next, group) =>
                  p.onChange(
                    p.blocks.map((b, i) => (i === index ? next : b)),
                    group,
                  )
                }
              />
            </BlockCard>
          )}
        </Index>
        <AddBar
          inCard={p.inCard}
          onAdd={(block) => p.onChange([...p.blocks, block], false)}
        />
      </List>
    );
  }

  function BlockEditor(p: {
    block: Accessor<ComponentBlock>;
    inCard: boolean;
    onChange: (block: ComponentBlock, group?: boolean) => void;
  }) {
    return (
      <Switch>
        <Match when={p.block().type === "Container"}>
          {(() => {
            const card = () => p.block() as Extract<ComponentBlock, { type: "Container" }>;
            return (
              <Stack>
                <Inline>
                  <Toggle
                    checked={!!card().accent}
                    disabled={props.disabled}
                    onChange={() =>
                      p.onChange(
                        { ...card(), accent: card().accent ? undefined : "#E0195F" },
                        false,
                      )
                    }
                    aria-label={t`Colour strip`}
                  />
                  <span>
                    <Trans>Colour strip</Trans>
                  </span>
                  <Show when={card().accent}>
                    <ColourWell
                      label={t`Colour of the strip`}
                      value={card().accent!}
                      onInput={(accent) => p.onChange({ ...card(), accent })}
                    />
                    <For each={SWATCHES}>
                      {(colour) => (
                        <Swatch
                          type="button"
                          aria-label={colour}
                          aria-pressed={card().accent?.toLowerCase() === colour.toLowerCase()}
                          style={{ background: colour }}
                          onClick={() => p.onChange({ ...card(), accent: colour }, false)}
                        />
                      )}
                    </For>
                  </Show>
                </Inline>
                <BlockList
                  blocks={card().components}
                  inCard
                  onChange={(components, group) =>
                    p.onChange({ ...card(), components }, group)
                  }
                />
              </Stack>
            );
          })()}
        </Match>

        <Match when={p.block().type === "Text"}>
          {(() => {
            const text = () => p.block() as Extract<ComponentBlock, { type: "Text" }>;
            const set = (content: string) => p.onChange({ ...text(), content });
            return (
              <TextField
                aria-label={t`Text`}
                autosize
                min-rows={2}
                maxlength={LIMITS.text}
                disabled={props.disabled}
                value={text().content}
                dir="auto"
                {...track(set)}
                onInput={(e) => set(e.currentTarget.value)}
              />
            );
          })()}
        </Match>

        <Match when={p.block().type === "Section"}>
          {(() => {
            const section = () => p.block() as Extract<ComponentBlock, { type: "Section" }>;
            const setText = (value: string) => p.onChange({ ...section(), text: [value] });
            const picture = () => section().thumbnail?.url ?? "";
            return (
              <Stack>
                <TextField
                  aria-label={t`Text`}
                  autosize
                  min-rows={2}
                  maxlength={LIMITS.text}
                  disabled={props.disabled}
                  value={section().text.join("\n")}
                  dir="auto"
                  {...track(setText)}
                  onInput={(e) => setText(e.currentTarget.value)}
                />
                <TextField
                  label={t`Picture beside it (address, optional)`}
                  placeholder="https://"
                  disabled={props.disabled || !!section().button}
                  value={picture()}
                  dir="ltr"
                  onInput={(e) => {
                    const url = e.currentTarget.value;
                    p.onChange({
                      ...section(),
                      thumbnail: url ? { url } : undefined,
                    });
                  }}
                />
                <Inline>
                  <Toggle
                    checked={!!section().button}
                    disabled={props.disabled}
                    aria-label={t`A button beside it instead of a picture`}
                    onChange={() =>
                      p.onChange(
                        {
                          ...section(),
                          thumbnail: undefined,
                          button: section().button ? undefined : newButton(),
                        },
                        false,
                      )
                    }
                  />
                  <span>
                    <Trans>A button beside it instead of a picture</Trans>
                  </span>
                </Inline>
                <Show when={section().button?.type === "Button"}>
                  <ButtonEditor
                    button={() => section().button as Button}
                    onChange={(button, group) => p.onChange({ ...section(), button }, group)}
                  />
                </Show>
              </Stack>
            );
          })()}
        </Match>

        <Match when={p.block().type === "Gallery"}>
          {(() => {
            const gallery = () => p.block() as Extract<ComponentBlock, { type: "Gallery" }>;
            return (
              <Stack>
                <Index each={gallery().items}>
                  {(item, i) => (
                    <Inline>
                      <Grow>
                        <TextField
                          aria-label={t`Picture address`}
                          placeholder="https://"
                          disabled={props.disabled}
                          value={item().url ?? ""}
                          dir="ltr"
                          onInput={(e) => {
                            const url = e.currentTarget.value;
                            p.onChange({
                              ...gallery(),
                              items: gallery().items.map((it, j) =>
                                j === i ? { ...it, url } : it,
                              ),
                            });
                          }}
                        />
                      </Grow>
                      <Tool
                        type="button"
                        data-danger=""
                        aria-label={t`Remove`}
                        disabled={props.disabled || gallery().items.length === 1}
                        onClick={() =>
                          p.onChange(
                            { ...gallery(), items: gallery().items.filter((_, j) => j !== i) },
                            false,
                          )
                        }
                      >
                        <Icon name="x" size={16} />
                      </Tool>
                    </Inline>
                  )}
                </Index>
                <Show when={gallery().items.length < 10}>
                  <div>
                    <Button
                      size="sm"
                      variant="tonal"
                      isDisabled={props.disabled}
                      onPress={() =>
                        p.onChange(
                          { ...gallery(), items: [...gallery().items, { url: "" }] },
                          false,
                        )
                      }
                    >
                      <Trans>Add a picture</Trans>
                    </Button>
                  </div>
                </Show>
                <Hint>
                  <Trans>
                    Pictures are shown from their address: use an https link
                    to an image (png, jpg, gif, webp).
                  </Trans>
                </Hint>
              </Stack>
            );
          })()}
        </Match>

        <Match when={p.block().type === "Separator"}>
          {(() => {
            const line = () => p.block() as Extract<ComponentBlock, { type: "Separator" }>;
            return (
              <Inline>
                <Toggle
                  checked={line().divider !== false}
                  disabled={props.disabled}
                  aria-label={t`Show a line`}
                  onChange={() =>
                    p.onChange({ ...line(), divider: line().divider === false }, false)
                  }
                />
                <span>
                  <Trans>Show a line</Trans>
                </span>
                <Segmented
                  aria-label={t`Space`}
                  value={line().spacing ?? "Small"}
                  onChange={(spacing) => p.onChange({ ...line(), spacing }, false)}
                  options={[
                    { value: "Small", label: t`Small space` },
                    { value: "Large", label: t`Large space` },
                  ]}
                />
              </Inline>
            );
          })()}
        </Match>

        <Match when={p.block().type === "ActionRow"}>
          {(() => {
            const row = () => p.block() as Extract<ComponentBlock, { type: "ActionRow" }>;
            const isMenu = () => isSelect(row().components[0]);
            const ownMenu = () => isOwnMenu(row());
            return (
              <Show
                when={!isMenu()}
                fallback={
                  <Show
                    when={ownMenu()}
                    fallback={
                      <BotMenuEditor
                        menu={() => row().components[0] as AnySelect}
                        onChange={(menu, group) =>
                          p.onChange({ ...row(), components: [menu] }, group)
                        }
                      />
                    }
                  >
                    <MenuEditor
                      menu={() => row().components[0] as Select}
                      onChange={(menu, group) =>
                        p.onChange({ ...row(), components: [menu] }, group)
                      }
                    />
                  </Show>
                }
              >
                <Stack>
                  <Index each={row().components}>
                    {(button, i) => (
                      <SubCard>
                        <SubHead>
                          <span>
                            <Trans>Button {i + 1}</Trans>
                          </span>
                          <Tool
                            type="button"
                            data-danger=""
                            aria-label={t`Remove`}
                            disabled={props.disabled || row().components.length === 1}
                            onClick={() =>
                              p.onChange(
                                {
                                  ...row(),
                                  components: row().components.filter((_, j) => j !== i),
                                },
                                false,
                              )
                            }
                          >
                            <Icon name="x" size={16} />
                          </Tool>
                        </SubHead>
                        <ButtonEditor
                          button={button as Accessor<Button>}
                          onChange={(next, group) =>
                            p.onChange(
                              {
                                ...row(),
                                components: row().components.map((c, j) =>
                                  j === i ? next : c,
                                ),
                              },
                              group,
                            )
                          }
                        />
                      </SubCard>
                    )}
                  </Index>
                  <Show when={row().components.length < LIMITS.buttons}>
                    <div>
                      <Button
                        size="sm"
                        variant="tonal"
                        isDisabled={props.disabled || used().components >= LIMITS.components}
                        onPress={() =>
                          p.onChange(
                            { ...row(), components: [...row().components, newButton()] },
                            false,
                          )
                        }
                      >
                        <Trans>Add a button</Trans>
                      </Button>
                    </div>
                  </Show>
                </Stack>
              </Show>
            );
          })()}
        </Match>
      </Switch>
    );
  }

  function ButtonEditor(p: {
    button: Accessor<Button>;
    onChange: (button: Button, group?: boolean) => void;
  }) {
    const action = () => actionOf(p.button());
    const actionValue = () => {
      const a = action();
      return a.type === "open" && a.kind ? `open:${a.kind}` : a.type;
    };
    const setBotId = (id: string) =>
      p.onChange(withAction(p.button(), { type: "bot", id }));
    const setLabel = (label: string) => p.onChange({ ...p.button(), label });
    return (
      <Stack>
        <Pair>
          <TextField
            label={t`Words on the button`}
            maxlength={LIMITS.label}
            disabled={props.disabled}
            value={p.button().label ?? ""}
            dir="auto"
            {...track(setLabel)}
            onInput={(e) => setLabel(e.currentTarget.value)}
          />
          <EmojiField>
            <TextField
              label={t`Emoji`}
              maxlength={32}
              disabled={props.disabled}
              value={p.button().emoji ?? ""}
              placeholder="🎫"
              onInput={(e) => {
                const emoji = e.currentTarget.value.trim();
                p.onChange({ ...p.button(), emoji: emoji || undefined });
              }}
            />
          </EmojiField>
        </Pair>
        <FieldLabel>
          <Trans>What it does</Trans>
        </FieldLabel>
        <FloatingSelect
          aria-label={t`What it does`}
          value={actionValue()}
          disabled={props.disabled}
          onChange={(e) => {
            const value = e.currentTarget.value;
            const next: ButtonAction =
              value === "link"
                ? { type: "link", url: "https://" }
                : value === "bot"
                  ? { type: "bot", id: `button-${Date.now().toString(36)}` }
                  : value.startsWith("open")
                  ? { type: "open", kind: value.split(":")[1] }
                  : ({ type: value } as ButtonAction);
            p.onChange(withAction(p.button(), next), false);
          }}
        >
          <For each={kindOptions()}>
            {(option) => <MenuItem value={option.value}>{option.label}</MenuItem>}
          </For>
        </FloatingSelect>
        <Show when={action().type === "bot"}>
          <TextField
            label={t`Id the bot gets (not starting with zt:)`}
            maxlength={100}
            dir="ltr"
            disabled={props.disabled}
            value={p.button().custom_id ?? ""}
            onInput={(e) => setBotId(e.currentTarget.value.trim())}
          />
        </Show>
        <Show when={p.button().style === "Link"}>
          <TextField
            label={t`Website address`}
            placeholder="https://"
            dir="ltr"
            disabled={props.disabled}
            value={p.button().url ?? ""}
            onInput={(e) => p.onChange({ ...p.button(), url: e.currentTarget.value })}
          />
        </Show>
        <Show when={p.button().style !== "Link"}>
          <FieldLabel>
            <Trans>Colour</Trans>
          </FieldLabel>
          <Styles role="radiogroup" aria-label={t`Colour`}>
            <For
              each={
                [
                  ["Primary", t`Main`],
                  ["Secondary", t`Grey`],
                  ["Success", t`Green`],
                  ["Danger", t`Red`],
                ] as [Button["style"], string][]
              }
            >
              {([style, label]) => (
                <StyleChip
                  type="button"
                  role="radio"
                  data-tone={style}
                  aria-checked={p.button().style === style}
                  disabled={props.disabled}
                  onClick={() => p.onChange({ ...p.button(), style }, false)}
                >
                  {label}
                </StyleChip>
              )}
            </For>
          </Styles>
        </Show>
      </Stack>
    );
  }

  function MenuEditor(p: {
    menu: Accessor<Select>;
    onChange: (menu: Select, group?: boolean) => void;
  }) {
    // what a menu can list here: the kinds, or a ticket's own actions
    const choices = (): {
      value: string;
      label: string;
      emoji?: string;
      description?: string;
    }[] =>
      props.place === "panel"
        ? props.kinds.map((kind) => ({
            value: kind.id,
            label: kind.name,
            emoji: kind.emoji,
            description: kind.description,
          }))
        : actionsOf(props.place).map((action) => ({
            value: action,
            label: actionWords()[action],
            emoji: ACTION_EMOJI[action],
          }));
    const option = (value: string) => p.menu().options.find((o) => o.value === value);
    const setOption = (value: string, change: Partial<Select["options"][number]>) =>
      p.onChange({
        ...p.menu(),
        options: p.menu().options.map((o) => (o.value === value ? { ...o, ...change } : o)),
      });
    const setPlaceholder = (placeholder: string) =>
      p.onChange({ ...p.menu(), placeholder });
    return (
      <Stack>
        <TextField
          label={t`Words in the closed menu`}
          maxlength={150}
          disabled={props.disabled}
          value={p.menu().placeholder ?? ""}
          dir="auto"
          {...track(setPlaceholder)}
          onInput={(e) => setPlaceholder(e.currentTarget.value)}
        />
        <FieldLabel>
          <Show
            when={props.place === "panel"}
            fallback={<Trans>Choices (each does that action in the ticket)</Trans>}
          >
            <Trans>Choices (each opens a ticket of that kind)</Trans>
          </Show>
        </FieldLabel>
        <For each={choices()}>
          {(choice) => (
            <SubCard data-off={option(choice.value) ? undefined : ""}>
              <SubHead>
                <Toggle
                  checked={!!option(choice.value)}
                  disabled={
                    props.disabled ||
                    (!!option(choice.value) && p.menu().options.length === 1)
                  }
                  aria-label={choice.label}
                  onChange={() =>
                    p.onChange(
                      {
                        ...p.menu(),
                        options: option(choice.value)
                          ? p.menu().options.filter((o) => o.value !== choice.value)
                          : // in the order of the choices
                            choices()
                              .filter((c) => c.value === choice.value || option(c.value))
                              .map(
                                (c) =>
                                  option(c.value) ?? {
                                    label: c.label,
                                    value: c.value,
                                    ...(c.emoji ? { emoji: c.emoji } : {}),
                                    ...(c.description ? { description: c.description } : {}),
                                  },
                              ),
                      },
                      false,
                    )
                  }
                />
                <span dir="auto">{choice.label}</span>
              </SubHead>
              <Show when={option(choice.value)}>
                {(o) => (
                  <>
                    <Pair>
                      <TextField
                        label={t`Words`}
                        maxlength={100}
                        disabled={props.disabled}
                        value={o().label}
                        dir="auto"
                        onInput={(e) => setOption(choice.value, { label: e.currentTarget.value })}
                      />
                      <EmojiField>
                        <TextField
                          label={t`Emoji`}
                          maxlength={32}
                          disabled={props.disabled}
                          value={o().emoji ?? ""}
                          onInput={(e) =>
                            setOption(choice.value, {
                              emoji: e.currentTarget.value.trim() || undefined,
                            })
                          }
                        />
                      </EmojiField>
                    </Pair>
                    <TextField
                      label={t`Line under it (optional)`}
                      maxlength={100}
                      disabled={props.disabled}
                      value={o().description ?? ""}
                      dir="auto"
                      onInput={(e) =>
                        setOption(choice.value, {
                          description: e.currentTarget.value || undefined,
                        })
                      }
                    />
                  </>
                )}
              </Show>
            </SubCard>
          )}
        </For>
      </Stack>
    );
  }

  /** A menu of the ticket bot's own: choices it lists, or a picker of
   * members, roles or channels; what is chosen reaches the bot */
  function BotMenuEditor(p: {
    menu: Accessor<AnySelect>;
    onChange: (menu: AnySelect, group?: boolean) => void;
  }) {
    const kinds = () =>
      [
        ["StringSelect", t`Your choices`],
        ["UserSelect", t`Members`],
        ["RoleSelect", t`Roles`],
        ["MentionableSelect", t`Members and roles`],
        ["ChannelSelect", t`Channels`],
      ] as [AnySelect["type"], string][];
    const setType = (type: AnySelect["type"]) => {
      const { custom_id, placeholder, min_values, max_values } = p.menu();
      const base = { custom_id, placeholder, min_values, max_values };
      p.onChange(
        type === "StringSelect"
          ? {
              ...base,
              type,
              options: [{ label: t`First choice`, value: "first" }],
            }
          : ({ ...base, type } as AnySelect),
        false,
      );
    };
    const options = () =>
      p.menu().type === "StringSelect" ? (p.menu() as Select).options : [];
    const setOptions = (list: Select["options"], group = true) =>
      p.onChange({ ...(p.menu() as Select), options: list }, group);
    const counts = (from: number) =>
      Array.from({ length: LIMITS.options + 1 - from }, (_, i) => i + from);
    return (
      <Stack>
        <Pair>
          <div>
            <FieldLabel>
              <Trans>What it lists</Trans>
            </FieldLabel>
            <FloatingSelect
              aria-label={t`What it lists`}
              value={p.menu().type}
              disabled={props.disabled}
              onChange={(e) => setType(e.currentTarget.value as AnySelect["type"])}
            >
              <For each={kinds()}>
                {([value, label]) => <MenuItem value={value}>{label}</MenuItem>}
              </For>
            </FloatingSelect>
          </div>
          <TextField
            label={t`Id the bot gets (not starting with zt:)`}
            maxlength={100}
            dir="ltr"
            disabled={props.disabled}
            value={p.menu().custom_id}
            onInput={(e) =>
              p.onChange({ ...p.menu(), custom_id: e.currentTarget.value.trim() })
            }
          />
        </Pair>
        <TextField
          label={t`Words in the closed menu`}
          maxlength={150}
          disabled={props.disabled}
          value={p.menu().placeholder ?? ""}
          dir="auto"
          onInput={(e) => p.onChange({ ...p.menu(), placeholder: e.currentTarget.value })}
        />
        <Pair>
          <div>
            <FieldLabel>
              <Trans>Least to choose</Trans>
            </FieldLabel>
            <FloatingSelect
              aria-label={t`Least to choose`}
              value={String(p.menu().min_values ?? 1)}
              disabled={props.disabled}
              onChange={(e) =>
                p.onChange({ ...p.menu(), min_values: Number(e.currentTarget.value) }, false)
              }
            >
              <For each={counts(0)}>
                {(n) => <MenuItem value={String(n)}>{String(n)}</MenuItem>}
              </For>
            </FloatingSelect>
          </div>
          <div>
            <FieldLabel>
              <Trans>Most to choose</Trans>
            </FieldLabel>
            <FloatingSelect
              aria-label={t`Most to choose`}
              value={String(p.menu().max_values ?? 1)}
              disabled={props.disabled}
              onChange={(e) =>
                p.onChange({ ...p.menu(), max_values: Number(e.currentTarget.value) }, false)
              }
            >
              <For each={counts(1)}>
                {(n) => <MenuItem value={String(n)}>{String(n)}</MenuItem>}
              </For>
            </FloatingSelect>
          </div>
        </Pair>
        <Show when={p.menu().type === "StringSelect"}>
          <FieldLabel>
            <Trans>Choices</Trans>
          </FieldLabel>
          <Index each={options()}>
            {(option, i) => (
              <SubCard>
                <SubHead>
                  <span>{t`Choice ${i + 1}`}</span>
                  <Tool
                    type="button"
                    data-danger=""
                    aria-label={t`Remove`}
                    disabled={props.disabled || options().length === 1}
                    onClick={() =>
                      setOptions(options().filter((_, j) => j !== i), false)
                    }
                  >
                    <Icon name="x" size={16} />
                  </Tool>
                </SubHead>
                <Pair>
                  <TextField
                    label={t`Words`}
                    maxlength={100}
                    disabled={props.disabled}
                    value={option().label}
                    dir="auto"
                    onInput={(e) =>
                      setOptions(
                        options().map((o, j) =>
                          j === i ? { ...o, label: e.currentTarget.value } : o,
                        ),
                      )
                    }
                  />
                  <EmojiField>
                    <TextField
                      label={t`Emoji`}
                      maxlength={32}
                      disabled={props.disabled}
                      value={option().emoji ?? ""}
                      onInput={(e) =>
                        setOptions(
                          options().map((o, j) =>
                            j === i
                              ? { ...o, emoji: e.currentTarget.value.trim() || undefined }
                              : o,
                          ),
                        )
                      }
                    />
                  </EmojiField>
                </Pair>
                <Pair>
                  <TextField
                    label={t`Value the bot gets`}
                    maxlength={100}
                    dir="ltr"
                    disabled={props.disabled}
                    value={option().value}
                    onInput={(e) =>
                      setOptions(
                        options().map((o, j) =>
                          j === i ? { ...o, value: e.currentTarget.value.trim() } : o,
                        ),
                      )
                    }
                  />
                  <TextField
                    label={t`Line under it (optional)`}
                    maxlength={100}
                    disabled={props.disabled}
                    value={option().description ?? ""}
                    dir="auto"
                    onInput={(e) =>
                      setOptions(
                        options().map((o, j) =>
                          j === i
                            ? { ...o, description: e.currentTarget.value || undefined }
                            : o,
                        ),
                      )
                    }
                  />
                </Pair>
              </SubCard>
            )}
          </Index>
          <Show when={options().length < LIMITS.options}>
            <div>
              <Button
                size="sm"
                variant="tonal"
                isDisabled={props.disabled}
                onPress={() =>
                  setOptions(
                    [
                      ...options(),
                      {
                        label: t`Choice ${options().length + 1}`,
                        value: `choice-${options().length + 1}`,
                      },
                    ],
                    false,
                  )
                }
              >
                <Trans>Add a choice</Trans>
              </Button>
            </div>
          </Show>
        </Show>
      </Stack>
    );
  }

  // Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z inside the editor
  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  };

  const [wide, setWide] = createSignal(true);
  let root: HTMLDivElement | undefined;
  const observer = new ResizeObserver(([entry]) =>
    setWide(entry.contentRect.width >= 760),
  );
  queueMicrotask(() => root && observer.observe(root));
  onCleanup(() => observer.disconnect());
  const [view, setView] = createSignal<"edit" | "preview">("edit");

  return (
    <Studio ref={root} data-wide={wide() ? "" : undefined} onKeyDown={onKeyDown}>
      <Toolbar>
        <FloatingSelect
          aria-label={t`Start from`}
          value=""
          disabled={props.disabled}
          onChange={(e) => {
            const start = starts().find((s) => s.id === e.currentTarget.value);
            if (start) setBlocks(start.build(), false);
          }}
        >
          <MenuItem value="">{t`Start from a template…`}</MenuItem>
          <For each={starts()}>
            {(start) => <MenuItem value={start.id}>{start.name}</MenuItem>}
          </For>
        </FloatingSelect>
        <Tool
          type="button"
          title={t`Undo`}
          aria-label={t`Undo`}
          disabled={!past().length || props.disabled}
          onClick={undo}
        >
          <Icon name="arrow-counter-clockwise" size={18} />
        </Tool>
        <Tool
          type="button"
          title={t`Redo`}
          aria-label={t`Redo`}
          disabled={!future().length || props.disabled}
          onClick={redo}
        >
          <Icon name="arrow-clockwise" size={18} />
        </Tool>
      </Toolbar>
      <Meters>
        <Meter data-over={used().components > LIMITS.components ? "" : undefined}>
          {t`${used().components} of ${LIMITS.components} parts used`}
        </Meter>
        <Meter data-over={used().rows > LIMITS.rows ? "" : undefined}>
          {t`${used().rows} of ${LIMITS.rows} rows of controls`}
        </Meter>
        <Meter data-over={used().text > LIMITS.text ? "" : undefined}>
          {t`${used().text} of ${LIMITS.text} characters`}
        </Meter>
      </Meters>
      <Toolbar>
        <Show when={!wide()}>
          <ViewSwitch>
            <Segmented
              aria-label={t`View`}
              value={view()}
              onChange={setView}
              options={[
                { value: "edit", label: t`Edit` },
                { value: "preview", label: t`Preview` },
              ]}
            />
          </ViewSwitch>
        </Show>
      </Toolbar>

      <Variables>
        <FieldLabel>
          <Trans>Fill in when sent (click, then it goes where you type):</Trans>
        </FieldLabel>
        <For each={VARIABLES[props.place]}>
          {(name) => (
            <VarChip
              type="button"
              // keep the text field's cursor
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(name)}
              title={sample()[name]}
            >
              {`{${name}}`}
            </VarChip>
          )}
        </For>
      </Variables>

      <Panes>
        <Show when={wide() || view() === "edit"}>
          <Editor>
            <Show when={props.withContent !== false}>
            <TextField
              label={t`Plain text above (optional, mentions work here)`}
              autosize
              min-rows={1}
              maxlength={LIMITS.content}
              disabled={props.disabled}
              value={props.value.content}
              dir="auto"
              {...track((content) => change({ ...props.value, content }))}
              onInput={(e) => change({ ...props.value, content: e.currentTarget.value })}
            />
            </Show>
            <BlockList blocks={props.value.components} inCard={false} onChange={setBlocks} />
          </Editor>
        </Show>
        <Show when={wide() || view() === "preview"}>
          <PreviewPane>
            <FieldLabel>
              <Trans>As members will see it</Trans>
            </FieldLabel>
            <MessageFrame data-testid="studio-preview">
              <Avatar
                size={40}
                src={props.server.iconURL}
                fallback={props.server.name.slice(0, 1)}
              />
              <MessageBody>
                <MessageHead>
                  <strong dir="auto">{props.server.name}</strong>
                  <ServerBadge>
                    <Trans>Server</Trans>
                  </ServerBadge>
                  <time>
                    <Trans>Today</Trans>
                  </time>
                </MessageHead>
                <Show when={props.value.content.trim()}>
                  <Markdown content={fillText(props.value.content, sample())} />
                </Show>
                <MessageComponents
                  blocks={preview()}
                  channelId="preview"
                  messageId="preview"
                  serverId={props.server.id}
                  preview
                />
                <Show when={!props.value.components.length}>
                  <Hint>
                    <Trans>Add a block or start from a template.</Trans>
                  </Hint>
                </Show>
              </MessageBody>
            </MessageFrame>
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
            <Show when={messageOnly() && !issues().length}>
              <Hint>
                <Trans>
                  Nothing here opens a ticket: it is posted as a message only.
                  Add a button or a menu to open tickets from it.
                </Trans>
              </Hint>
            </Show>
          </PreviewPane>
        </Show>
      </Panes>
    </Studio>
  );

  function nameOf(block: ComponentBlock): JSX.Element {
    switch (block.type) {
      case "Container":
        return t`Card`;
      case "Text":
        return t`Text block`;
      case "Section":
        return t`Text and picture`;
      case "Gallery":
        return t`Pictures`;
      case "Separator":
        return t`Line`;
      case "ActionRow":
        return isSelect(block.components[0])
          ? block.components.some(isBotControl)
            ? t`Bot menu`
            : t`Menu`
          : t`Buttons`;
      default:
        return block.type;
    }
  }
}

function iconOf(block: ComponentBlock): IconName {
  switch (block.type) {
    case "Container":
      return "squares-four";
    case "Text":
      return "text-t";
    case "Section":
    case "Gallery":
      return "image";
    case "Separator":
      return "minus";
    case "ActionRow":
      return isSelect(block.components[0]) ? "list-bullets" : "radio-button";
    default:
      return "square";
  }
}

function fillText(text: string, values: Record<string, string>) {
  return text.replace(/\{([a-z.]+)\}/g, (all, key: string) =>
    key in values ? values[key] : all,
  );
}

/** Colours a card's strip starts from; any other is one click away */
const SWATCHES = ["#E0195F", "#55DCC8", "#5865F2", "#F5A623", "#2ECC71", "#D92D2D", "#9B59B6", "#ECEFF4"];

/* ---------- look ---------- */

const Studio = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    minWidth: 0,
  },
});

const Toolbar = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
    "&:empty": { display: "none" },
    "& > :first-child": { minWidth: 0, flex: "1 1 200px", maxWidth: "320px" },
    _phone: { "& > :first-child": { maxWidth: "none" } },
  },
});

const ViewSwitch = styled("div", {
  base: { marginInlineStart: "auto", _phone: { width: "100%" } },
});

const Meters = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "6px" },
});

const Meter = styled("span", {
  base: {
    paddingInline: "8px",
    paddingBlock: "4px",
    borderRadius: "999px",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-secondary)",
    fontSize: "12px",
    fontVariantNumeric: "tabular-nums",
    "&[data-over]": {
      background: "color-mix(in srgb, var(--z-danger) 18%, transparent)",
      color: "var(--z-fg-primary)",
    },
  },
});

const Variables = styled("div", {
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" },
});

const VarChip = styled("button", {
  base: {
    paddingInline: "8px",
    height: "26px",
    borderRadius: "6px",
    border: "1px dashed var(--z-border-subtle)",
    background: "none",
    color: "var(--z-fg-primary)",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: "12px",
    direction: "ltr",
    cursor: "pointer",
    _hover: { background: "var(--z-nav-hover)" },
    _phone: { height: "36px" },
  },
});

const Panes = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "16px",
    alignItems: "start",
    "[data-wide] > &": {
      gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1fr)",
    },
  },
});

const Editor = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px", minWidth: 0 },
});

const PreviewPane = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
    "[data-wide] &": { position: "sticky", top: "12px" },
  },
});

const MessageFrame = styled("div", {
  base: {
    display: "flex",
    gap: "12px",
    padding: "16px",
    borderRadius: "var(--z-box-radius, 12px)",
    background: "var(--z-bg-app, #07080D)",
    border: "1px solid var(--z-border-subtle)",
  },
});

const MessageBody = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    flex: 1,
    minWidth: 0,
    color: "var(--z-fg-primary)",
    fontSize: "15px",
  },
});

const MessageHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    "& strong": { fontWeight: 600 },
    "& time": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const ServerBadge = styled("span", {
  base: {
    paddingInline: "5px",
    borderRadius: "4px",
    background: "var(--z-accent)",
    color: "#fff",
    fontSize: "10px",
    fontWeight: 700,
    lineHeight: "16px",
    textTransform: "uppercase",
  },
});

const Issues = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    margin: 0,
    padding: "10px 12px",
    listStyle: "none",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-danger) 12%, transparent)",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
    "& li": { display: "flex", gap: "6px", alignItems: "center" },
  },
});

const List = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 },
});

const BlockCard = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "12px",
    borderRadius: "10px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-box-bg, transparent)",
    minWidth: 0,
    "&[data-card]": {
      background: "color-mix(in srgb, var(--z-fg-primary) 3%, transparent)",
    },
    _phone: { padding: "10px" },
  },
});

const BlockHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
  },
});

const BlockName = styled("span", {
  base: { fontSize: "13px", fontWeight: 700, color: "var(--z-fg-primary)" },
});

const HeadTools = styled("div", {
  base: { display: "flex", gap: "2px", marginInlineStart: "auto" },
});

const Tool = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "30px",
    height: "30px",
    flexShrink: 0,
    border: "none",
    borderRadius: "6px",
    background: "none",
    color: "var(--z-fg-muted)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    "&[data-danger]:hover": { color: "var(--z-danger)" },
    _disabled: { opacity: 0.35, cursor: "default", background: "none" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    _phone: { width: "40px", height: "40px" },
  },
});

const AddRow = styled("div", {
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" },
});

const AddLabel = styled("span", {
  base: { fontSize: "12px", fontWeight: 700, color: "var(--z-fg-secondary)" },
});

const AddChip = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "30px",
    paddingInline: "10px",
    borderRadius: "999px",
    border: "1px solid var(--z-border-subtle)",
    background: "none",
    color: "var(--z-fg-secondary)",
    fontFamily: "inherit",
    fontSize: "13px",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    _disabled: { opacity: 0.4, cursor: "default" },
    _phone: { height: "40px" },
  },
});

const Stack = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "10px", minWidth: 0 },
});

const Inline = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
    fontSize: "14px",
    color: "var(--z-fg-primary)",
  },
});

const Grow = styled("div", { base: { flex: 1, minWidth: 0 } });

const Pair = styled("div", {
  base: {
    display: "flex",
    gap: "8px",
    alignItems: "flex-end",
    "& > :first-child": { flex: 1, minWidth: 0 },
  },
});

const EmojiField = styled("div", { base: { width: "88px", flexShrink: 0 } });

const SubCard = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "10px",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
    "&[data-off]": { opacity: 0.7 },
  },
});

const SubHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    "& > span": { flex: 1 },
  },
});

const FieldLabel = styled("span", {
  base: { fontSize: "12px", fontWeight: 700, color: "var(--z-fg-secondary)" },
});

const Hint = styled("span", {
  base: { fontSize: "12px", color: "var(--z-fg-muted)" },
});

const Swatch = styled("button", {
  base: {
    width: "22px",
    height: "22px",
    borderRadius: "50%",
    border: "2px solid transparent",
    cursor: "pointer",
    "&[aria-pressed=true]": { borderColor: "var(--z-fg-primary)" },
    _phone: { width: "30px", height: "30px" },
  },
});

const Styles = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "6px" },
});

const StyleChip = styled("button", {
  base: {
    height: "30px",
    paddingInline: "12px",
    borderRadius: "6px",
    border: "2px solid transparent",
    color: "#fff",
    fontFamily: "inherit",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
    "&[data-tone=Primary]": { background: "var(--z-accent, #E0195F)" },
    "&[data-tone=Secondary]": { background: "var(--z-bg-raised, #151622)" },
    "&[data-tone=Success]": { background: "#55DCC8", color: "#0D0E16" },
    "&[data-tone=Danger]": { background: "var(--z-danger, #D92D2D)" },
    "&[aria-checked=true]": {
      borderColor: "var(--z-fg-primary)",
      boxShadow: "0 0 0 2px var(--z-bg-app, #07080D) inset",
    },
    _phone: { height: "40px" },
  },
});
