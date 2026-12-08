import { createFormControl, createFormGroup } from "solid-forms";
import { For, Match, Show, Switch, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { Server } from "@zrzur/sdk/solid";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";
import { decodeTime } from "ulid";

import { useClient } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import { Markdown } from "@revolt/markdown";
import {
  Avatar,
  Checkbox,
  Dialog,
  DialogProps,
  Form2,
  Ripple,
  TextField,
  Time,
} from "@revolt/ui";
import { BotLabel } from "@revolt/ui/components/features/profiles/BotLabel";
import { Icon } from "@revolt/ui/icons/Icon";

import { Modals } from "../types";

import { compareNames, textMatches } from "@revolt/common/lib/arabicFold";
import {
  askedGroups,
  askedPermissions,
  canAddBotToGroup,
  hasBit,
  inviteQuery,
  toggleBit,
} from "./addBotPermissions";
import {
  Allow,
  Body,
  BotName,
  Divider,
  Dots,
  Facts,
  Hint,
  Lead,
  NameLine,
  Pair,
  Panel,
  PanelTitle,
  Who,
} from "./consentParts";
import { usePermissionTitles } from "./permissionTitles";

/** Permissions that let a bot change the server or remove people */
const SENSITIVE = [2 ** 1, 2 ** 2, 2 ** 3, 2 ** 6, 2 ** 7, 2 ** 37];

/**
 * Add a bot, in two steps. First: who the bot is, what adding it allows, and
 * the server (or group) it goes to. Then, for a server: every permission it
 * asks for, each one untickable, and what we know about the bot. A group has
 * no permissions, so it is added from the first step.
 */
export function AddBotModal(props: DialogProps & Modals & { type: "add_bot" }) {
  const { t } = useLingui();
  const client = useClient();
  const titles = usePermissionTitles();

  // what the link asks for, else the bot's own default permissions
  // eslint-disable-next-line solid/reactivity
  const asked = askedPermissions(props.invite, props.permissions) ?? 0;
  // the person adding the bot may untick any of them
  const [granted, setGranted] = createSignal(asked);
  const [error, setError] = createSignal<unknown>();
  const [step, setStep] = createSignal<"place" | "permissions">("place");
  const [busy, setBusy] = createSignal(false);

  const has = (bit: number) => hasBit(asked, bit);

  // every permission asked for, grouped by what it touches; none is hidden
  const groups = () =>
    askedGroups(asked).map((group) => ({
      title: titles.group(group.id),
      bits: group.bits,
    }));

  const [filter, setFilter] = createSignal("");

  const places = createMemo(() => {
    const instance = client();
    return [
      ...instance.servers
        .filter((server) => server.havePermission("ManageServer"))
        // this won't always work, but we might as well try:
        .filter((server) => !server.getMember(props.invite.id)),
      // only your own groups: the server refuses anyone else's (NotOwner)
      ...instance.channels.filter((channel) =>
        canAddBotToGroup(channel, instance.user?.id, props.invite.id),
      ),
    ]
      .filter((place) => textMatches(place.name, filter()))
      .toSorted((a, b) => compareNames(a.name, b.name))
      .map((item) => ({ item, value: item.id }));
  });

  const form = createFormGroup({
    id: createFormControl([] as string[], { required: true }),
  });
  const chosen = () =>
    places().find((entry) => entry.value === form.controls.id.value[0])?.item;
  const toServer = () => chosen() instanceof Server;
  // a group has no permissions: it is added from the first step
  const toGroup = () => !!chosen() && !toServer();

  async function add() {
    const place = chosen();
    if (!place || busy()) return;
    setError(undefined);
    setBusy(true);
    try {
      // straight to the API so errors reach the user and the ticked
      // permissions are granted on a server
      const query = inviteQuery(place instanceof Server, granted());
      await client().api.post(
        `/bots/${props.invite.id as ""}/invite${query as ""}`,
        place instanceof Server ? { server: place.id } : { group: place.id },
      );
      props.onClose();
    } catch (failure) {
      // shown here, in the same dialog
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  const submit = Form2.useSubmitHandler(form, async () => {
    if (step() === "place" && toServer()) setStep("permissions");
    else await add();
  });

  const botAvatar = () =>
    props.invite.avatar?.previewUrl ??
    `${client().options.baseURL}/users/${props.invite.id}/default_avatar`;

  return (
    <Dialog
      size="sm"
      show={props.show}
      onClose={props.onClose}
      actions={
        step() === "place"
          ? [
              { text: <Trans>Cancel</Trans> },
              {
                text: toGroup() ? (
                  <Trans>Add bot</Trans>
                ) : (
                  <Trans>Continue</Trans>
                ),
                onClick: () => {
                  if (toServer()) setStep("permissions");
                  else void add();
                  return false;
                },
                isDisabled: !Form2.canSubmit(form) || busy(),
                isLoading: busy(),
              },
            ]
          : [
              {
                text: <Trans>Back</Trans>,
                onClick: () => {
                  setError(undefined);
                  setStep("place");
                  return false;
                },
              },
              {
                text: <Trans>Add bot</Trans>,
                onClick: () => {
                  void add();
                  return false;
                },
                isDisabled: busy(),
                isLoading: busy(),
              },
            ]
      }
      isDisabled={busy()}
    >
      <form onSubmit={submit} data-add-bot data-step={step()}>
        <Body>
          {/* the bot's own banner; a GIF or animated WebP plays */}
          <Show when={props.invite.banner?.createFileURL()}>
            {(src) => <BotBanner src={src()} alt="" />}
          </Show>
          <Pair aria-hidden="true">
            <Avatar
              size={64}
              src={botAvatar()}
              fallback={props.invite.username}
            />
            <Dots>
              <span />
              <span />
              <span />
            </Dots>
            <Avatar
              size={64}
              src={client().user?.animatedAvatarURL}
              fallback={client().user?.displayName ?? client().user?.username}
            />
          </Pair>
          <Who>
            <NameLine>
              <BotName>{props.invite.username}</BotName>
              <BotLabel verified={props.invite.verified} />
            </NameLine>
            <Switch>
              <Match when={step() === "place"}>
                <Lead>
                  <Trans>wants to join one of your servers</Trans>
                </Lead>
              </Match>
              <Match when={chosen()}>
                {(place) => (
                  <Lead>
                    <Trans>
                      What it may do on <bdi>{place().name}</bdi>
                    </Trans>
                  </Lead>
                )}
              </Match>
            </Switch>
          </Who>

          <Show when={step() === "place"}>
            <Panel>
              <PanelTitle>
                <Trans>This lets the bot:</Trans>
              </PanelTitle>
              <Allow>
                <li>
                  <Icon name="check-circle" size={18} />
                  <Trans>Join the server you choose</Trans>
                </li>
                <li>
                  <Icon name="check-circle" size={18} />
                  <Trans>Add its commands there</Trans>
                </li>
              </Allow>

              <Show when={props.invite.description}>
                <div use:scrollable={{ class: description() }}>
                  <Markdown content={props.invite.description} />
                </div>
              </Show>

              <Divider />
              <PanelTitle>
                <Trans>Add to server</Trans>
              </PanelTitle>
              <TextField
                value={filter()}
                variant="filled"
                placeholder={t`Search for groups...`}
                onKeyUp={(e) => setFilter(e.currentTarget.value)}
              />
              <Show
                when={places().length || filter()}
                fallback={
                  <Hint>
                    <Trans>
                      You have no server to add it to: you need Manage Server
                      there.
                    </Trans>
                  </Hint>
                }
              >
                <Form2.VirtualSelect
                  control={form.controls.id}
                  items={places()}
                  // as tall as the list, up to four rows
                  selectHeight={`${Math.min(Math.max(places().length, 1), 4) * 44}px`}
                >
                  {(item, selected) => (
                    <Item selected={selected} data-add-bot-place={item.id}>
                      <Ripple />
                      <Avatar
                        src={item.animatedIconURL}
                        fallback={item.name}
                        size={24}
                        shape={
                          item instanceof Server ? "circle" : "rounded-square"
                        }
                      />
                      <span>{item.name}</span>
                    </Item>
                  )}
                </Form2.VirtualSelect>
              </Show>
              <Hint>
                <Trans>You need Manage Server on that server.</Trans>
              </Hint>
            </Panel>
          </Show>

          <Show when={step() === "permissions"}>
            <Panel>
              <Show
                when={groups().length}
                fallback={
                  <Hint>
                    <Trans>The bot will not be granted any permissions.</Trans>
                  </Hint>
                }
              >
                <PanelTitle>
                  <Trans>On a server the bot gets:</Trans>
                </PanelTitle>
                <Hint>
                  <Trans>Untick anything you do not want to give it.</Trans>
                </Hint>
                <Show when={SENSITIVE.some(has)}>
                  <Legend>
                    <Icon name="warning" size={12} />
                    <Trans>
                      Lets the bot change the server or remove people.
                    </Trans>
                  </Legend>
                </Show>
                <PermList>
                  <For each={groups()}>
                    {(entry) => (
                      <PermGroup>
                        <GroupTitle>{entry.title}</GroupTitle>
                        <For each={entry.bits}>
                          {(bit) => (
                            <Perm data-sensitive={SENSITIVE.includes(bit)}>
                              <Checkbox
                                name={`permission-${bit}`}
                                checked={hasBit(granted(), bit)}
                                onChange={() =>
                                  setGranted((value) => toggleBit(value, bit))
                                }
                              >
                                <span>{titles.name(bit)}</span>
                                <Show when={SENSITIVE.includes(bit)}>
                                  <Icon name="warning" size={14} />
                                </Show>
                              </Checkbox>
                            </Perm>
                          )}
                        </For>
                      </PermGroup>
                    )}
                  </For>
                </PermList>
              </Show>

              <Divider />
              <Facts>
                <li>
                  <Icon name="shield-check" size={16} />
                  <Show
                    when={props.invite.verified}
                    fallback={<Trans>This bot is not verified by Zrzur.</Trans>}
                  >
                    <Trans>Zrzur verified who runs this bot.</Trans>
                  </Show>
                </li>
                <Show when={props.invite.creator}>
                  {(creator) => (
                    <li>
                      <Icon name="user" size={16} />
                      <Trans>
                        Made by{" "}
                        <bdi>{creator().displayName ?? creator().username}</bdi>
                      </Trans>
                    </li>
                  )}
                </Show>
                <li>
                  <Icon name="clock" size={16} />
                  <span>
                    <Trans>
                      Registered since{" "}
                      <Time
                        format="calendar"
                        value={decodeTime(props.invite.id)}
                      />
                    </Trans>
                  </span>
                </li>
              </Facts>
            </Panel>
          </Show>

          <Show when={error()}>
            <TranslatedError error={error()} />
          </Show>
        </Body>
      </form>
    </Dialog>
  );
}

const description = cva({
  base: {
    maxHeight: "96px",
    padding: "10px 12px",
    // the one box of the app, as in the invite window
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    background: "var(--z-box-bg)",
  },
});

const Item = styled("div", {
  base: {
    height: "44px",
    display: "flex",
    position: "relative",
    alignItems: "center",
    gap: "10px",
    paddingInline: "10px",
    borderRadius: "var(--z-radius, 10px)",
    color: "var(--z-fg-primary)",
    "& span": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
  variants: {
    selected: {
      true: {
        background: "color-mix(in srgb, var(--z-accent) 18%, transparent)",
        boxShadow: "inset 0 0 0 1px var(--z-accent)",
      },
    },
  },
});

const PermList = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    maxHeight: "260px",
    overflowY: "auto",
    paddingInlineEnd: "4px",
  },
});

const PermGroup = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "6px" },
});

const GroupTitle = styled("div", {
  base: {
    fontSize: "11px",
    fontWeight: 700,
    letterSpacing: "0.02em",
    color: "var(--z-fg-muted)",
  },
});

const Perm = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    minWidth: 0,
    fontSize: "14px",
    lineHeight: "22px",
    color: "var(--z-fg-primary)",
    "& span": { minWidth: 0, overflowWrap: "anywhere" },
    // a permission that lets the bot change the server or remove people
    "&[data-sensitive='true']": { "--z-icon-color": "var(--z-status-warning)" },
    "&[data-sensitive='true'] svg": {
      flexShrink: 0,
      color: "var(--z-status-warning)",
    },
  },
});

const Legend = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "12px",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "var(--z-status-warning)",
  },
});

/** the bot's banner on top of the dialog, in the profile banner's shape */
const BotBanner = styled("img", {
  base: {
    display: "block",
    width: "100%",
    aspectRatio: "680 / 240",
    objectFit: "cover",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
  },
});
