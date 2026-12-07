import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Bot, Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useError } from "@revolt/i18n";
import { useInstance } from "@revolt/instance";
import { getInviteLink } from "@revolt/modal/modals/inviteLink";
import {
  Avatar,
  Button,
  SettingsFormPanel,
  SettingsRow,
  SettingsSection,
  TextField,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { Membership, OfficialLink, officialCode } from "./officialLink";

/**
 * A verified bot's official server (its support server): one of the
 * owner's own servers, linked here, gets the custom link zrzur.cc/<code>
 * made from the bot's name, and the bot's profile gets a "Support server"
 * button that opens it. Only a verified bot can have one; the link goes
 * when the verification does.
 *
 * `linked` is the server id the bot record names (`official_server`),
 * `loading` is true while that record is read.
 */
export function OfficialServer(props: {
  bot: Bot;
  verified: boolean;
  linked?: string;
  loading?: boolean;
  /** the bot's username from its record, when its user isn't cached */
  username?: string;
}) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const describeError = useError();

  const [linkedId, setLinkedId] = createSignal<string>();
  const [code, setCode] = createSignal<string>();
  createEffect(
    on(
      () => props.linked,
      (id) => {
        setLinkedId(id || undefined);
        if (!id) setCode(undefined);
      },
    ),
  );

  const [picked, setPicked] = createSignal<string>();
  const [busy, setBusy] = createSignal<"link" | "unlink">();
  const [armed, setArmed] = createSignal(false);
  const [copied, setCopied] = createSignal(false);
  const [error, setError] = createSignal<string>();

  const me = () => client().user?.id;
  /**
   * The link the picked server already has, which linking replaces with
   * the bot's name (official and partner servers keep theirs: flags 1, 4)
   */
  const replaced = () => {
    const server = owned().find((s) => s.id === picked());
    if (!server || keepsOwn(server)) return;
    return server.vanityInvite?.code;
  };
  /** an official or partner server keeps the link it has (flags 1, 4) */
  const keepsOwn = (server?: Server) => {
    const flags = Number(server?.flags ?? 0);
    return !!server?.vanityInvite && !!(flags & 1 || flags & 4);
  };
  const pickedServer = () => owned().find((s) => s.id === picked());
  /** the servers the reader owns: only those can be the official server */
  const owned = createMemo(() =>
    client()
      .servers.toList()
      .filter((server) => !!me() && server.ownerId === me())
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  // whether the bot is in each server: the member cache first, then one
  // look per server; a look that fails leaves the choice open (the server
  // answers BotNotInServer)
  const [membership, setMembership] = createSignal<Record<string, Membership>>(
    {},
  );
  const looked = new Set<string>();
  createEffect(() => {
    if (!props.verified || linkedId()) return;
    for (const server of owned()) {
      if (looked.has(server.id)) continue;
      looked.add(server.id);
      const key = { server: server.id, user: props.bot.id };
      if (client().serverMembers?.hasByKey?.(key)) {
        setMembership((all) => ({ ...all, [server.id]: "member" }));
        continue;
      }
      client()
        .api.get(
          `/servers/${server.id as ""}/members/${props.bot.id as ""}` as never,
        )
        .then(() => "member" as const)
        .catch((failure: { type?: string }) =>
          failure?.type === "NotFound"
            ? ("absent" as const)
            : ("unknown" as const),
        )
        .then((state) =>
          setMembership((all) => ({ ...all, [server.id]: state })),
        );
    }
  });
  const isAbsent = (server: Server) => membership()[server.id] === "absent";

  /** zrzur.cc/<code>, as people see it */
  const shown = (value: string) =>
    getInviteLink(value, instance).replace(/^https?:\/\//, "");
  const preview = () =>
    officialCode(props.bot.user?.username ?? props.username);

  /** the link name the owner types; until then the bot's name is offered */
  const [name, setName] = createSignal<string>();
  const [renaming, setRenaming] = createSignal(false);
  const chosen = () => name() ?? preview();
  /** 3 to 32 of a-z, 0-9 and "-", no "-" at either end or twice in a row */
  const nameOk = () => {
    const value = chosen();
    return (
      !!value &&
      value.length >= 3 &&
      value.length <= 32 &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
    );
  };
  const nameError = () =>
    chosen() && !nameOk()
      ? t`3 to 32 characters: a-z, 0-9 and "-" between them.`
      : undefined;
  const typeName = (value: string) =>
    setName(value.trim().toLowerCase().replace(/\s+/g, "-"));

  const linkedServer = () => {
    const id = linkedId();
    return id ? client().servers.get(id) : undefined;
  };
  /** the link's code: the answer to linking, else the server's own link */
  const linkCode = () => code() ?? linkedServer()?.vanityInvite?.code;

  // the server's link isn't in the cache (a server this session hasn't
  // seen): the bot's public page names it
  createEffect(
    on(linkedId, (id) => {
      if (!id || linkCode()) return;
      client()
        .api.get(`/bots/${props.bot.id as ""}/invite`)
        // eslint-disable-next-line solid/reactivity -- only if still linked there
        .then((answer) => {
          const value = (
            answer as unknown as { official_server_invite?: string }
          ).official_server_invite;
          if (value && linkedId() === id) setCode(value);
        })
        .catch(() => undefined);
    }),
  );

  /** words for a refusal that say more here than the general ones */
  const refusal = (failure: unknown) => {
    const type = (failure as { type?: string } | undefined)?.type;
    if (type === "VanityTaken")
      return t`zrzur.cc/${chosen()} is already taken. Pick another name.`;
    if (type === "VanityReserved")
      return t`This name can't be used for a link. Pick another name.`;
    return describeError(failure);
  };

  async function link(server = picked()) {
    const own = keepsOwn(owned().find((s) => s.id === server));
    if (!server || busy() || (!own && !nameOk())) return;
    setBusy("link");
    setError(undefined);
    try {
      const answer = (await client().api.put(
        `/bots/${props.bot.id as ""}/official_server` as never,
        (own ? { server } : { server, code: chosen() }) as never,
      )) as unknown as OfficialLink;
      setCode(answer?.code || undefined);
      setLinkedId(server);
      setPicked(undefined);
      setName(undefined);
      setRenaming(false);
    } catch (failure) {
      if ((failure as { type?: string })?.type === "BotNotInServer")
        setMembership((all) => ({ ...all, [server]: "absent" }));
      setError(refusal(failure));
    } finally {
      setBusy(undefined);
    }
  }

  async function unlink() {
    if (busy()) return;
    if (!armed()) {
      setArmed(true);
      return;
    }
    setArmed(false);
    setBusy("unlink");
    setError(undefined);
    try {
      await client().api.delete(
        `/bots/${props.bot.id as ""}/official_server` as never,
      );
      setLinkedId(undefined);
      setCode(undefined);
    } catch (failure) {
      setError(refusal(failure));
    } finally {
      setBusy(undefined);
    }
  }

  function copy() {
    const value = linkCode();
    if (!value) return;
    void navigator.clipboard?.writeText(getInviteLink(value, instance));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <SettingsSection
      title={<Trans>Official server</Trans>}
      description={
        props.verified && !linkedId() && !props.loading ? (
          <span data-testid="official-explain">
            <Show
              when={preview()}
              fallback={
                <Trans>
                  Pick your official server and the name of its link. The bot's
                  profile shows a Support server button that opens it.
                </Trans>
              }
            >
              <Trans>
                Pick your official server and the name of its link, for example{" "}
                <Code dir="ltr">{shown(preview())}</Code>. The bot's profile
                shows a Support server button that opens it.
              </Trans>
            </Show>
          </span>
        ) : undefined
      }
    >
      <Switch>
        <Match when={!props.verified}>
          <SettingsFormPanel>
            <Muted data-testid="official-unverified">
              <Trans>
                An official server and its custom link come with verification.
              </Trans>
            </Muted>
          </SettingsFormPanel>
        </Match>

        <Match when={props.loading}>
          <SettingsFormPanel>
            <Muted role="status">
              <Trans>Loading…</Trans>
            </Muted>
          </SettingsFormPanel>
        </Match>

        <Match when={linkedId()}>
          <>
            <SettingsRow
              data-testid="official-linked"
              icon={
                <Avatar
                  size={32}
                  shape="rounded-square"
                  src={
                    linkedServer()?.animatedIconURL ?? linkedServer()?.iconURL
                  }
                  fallback={linkedServer()?.name ?? "?"}
                />
              }
              title={<>{linkedServer()?.name ?? <Trans>Your server</Trans>}</>}
              description={
                <Show when={linkCode()}>
                  <Code dir="ltr" data-testid="official-link">
                    {shown(linkCode()!)}
                  </Code>
                </Show>
              }
              control={() => (
                <Actions>
                  <Show when={!keepsOwn(linkedServer())}>
                    <Button
                      size="sm"
                      variant="text"
                      isDisabled={!!busy()}
                      onPress={() => {
                        setName(linkCode());
                        setRenaming(!renaming());
                      }}
                      data-testid="official-rename"
                    >
                      <Trans>Change name</Trans>
                    </Button>
                  </Show>
                  <Show when={linkCode()}>
                    <Button size="sm" variant="tonal" onPress={copy}>
                      <Icon name="copy" size={16} />
                      <Show when={copied()} fallback={<Trans>Copy link</Trans>}>
                        <Trans>Copied</Trans>
                      </Show>
                    </Button>
                  </Show>
                  <Button
                    size="sm"
                    variant={armed() ? "_error" : "text"}
                    isDisabled={!!busy()}
                    onPress={() => void unlink()}
                    onBlur={() => setArmed(false)}
                  >
                    <Switch fallback={<Trans>Unlink</Trans>}>
                      <Match when={busy() === "unlink"}>
                        <Trans>Unlinking…</Trans>
                      </Match>
                      <Match when={armed()}>
                        <Trans>Press again to unlink</Trans>
                      </Match>
                    </Switch>
                  </Button>
                </Actions>
              )}
            />
            <Show when={renaming()}>
              <SettingsFormPanel data-testid="official-rename-panel">
                <TextField
                  label={t`New link name`}
                  helper={nameError() ? undefined : shown(chosen() || "…")}
                  error={nameError()}
                  dir="ltr"
                  maxlength={32}
                  value={chosen()}
                  onInput={(e) => typeName(e.currentTarget.value)}
                />
                <Actions>
                  <Button
                    size="sm"
                    isDisabled={
                      !nameOk() || chosen() === linkCode() || !!busy()
                    }
                    onPress={() => void link(linkedId())}
                  >
                    <Show
                      when={busy() === "link"}
                      fallback={<Trans>Save name</Trans>}
                    >
                      <Trans>Saving…</Trans>
                    </Show>
                  </Button>
                  <Button
                    size="sm"
                    variant="text"
                    onPress={() => {
                      setRenaming(false);
                      setName(undefined);
                    }}
                  >
                    <Trans>Cancel</Trans>
                  </Button>
                </Actions>
              </SettingsFormPanel>
            </Show>
          </>
        </Match>

        <Match when={true}>
          <SettingsFormPanel>
            <Show
              when={owned().length}
              fallback={
                <Muted data-testid="official-none">
                  <Trans>
                    You don't own a server yet. Create one and add the bot to it
                    first.
                  </Trans>
                </Muted>
              }
            >
              <Choices
                role="radiogroup"
                aria-label={t`Official server`}
                data-testid="official-picker"
              >
                <For each={owned()}>
                  {(server) => (
                    <Choice
                      data-checked={picked() === server.id}
                      data-disabled={isAbsent(server)}
                    >
                      <input
                        type="radio"
                        name={`official-server-${props.bot.id}`}
                        value={server.id}
                        checked={picked() === server.id}
                        disabled={isAbsent(server) || !!busy()}
                        onChange={() => setPicked(server.id)}
                      />
                      <Avatar
                        size={32}
                        shape="rounded-square"
                        src={server.animatedIconURL ?? server.iconURL}
                        fallback={server.name}
                      />
                      <ChoiceText>
                        <ChoiceName>{server.name}</ChoiceName>
                        <Show when={isAbsent(server)}>
                          <Hint data-testid="official-absent">
                            <Trans>Add the bot to this server first</Trans>
                          </Hint>
                        </Show>
                      </ChoiceText>
                    </Choice>
                  )}
                </For>
              </Choices>
              <Show
                when={!keepsOwn(pickedServer())}
                fallback={
                  <Hint data-testid="official-keeps">
                    <Trans>
                      This server keeps its own link{" "}
                      <Code dir="ltr">
                        {shown(pickedServer()!.vanityInvite!.code)}
                      </Code>
                      , and the bot's Support server button opens it.
                    </Trans>
                  </Hint>
                }
              >
                <TextField
                  label={t`Link name`}
                  helper={nameError() ? undefined : shown(chosen() || "…")}
                  error={nameError()}
                  dir="ltr"
                  maxlength={32}
                  value={chosen()}
                  onInput={(e) => typeName(e.currentTarget.value)}
                  data-testid="official-name"
                />
              </Show>
              <Show when={replaced()}>
                <Hint data-testid="official-replaces">
                  <Trans>
                    This server's current link{" "}
                    <Code dir="ltr">{shown(replaced()!)}</Code> will be replaced
                    by the bot's link.
                  </Trans>
                </Hint>
              </Show>
              <Actions>
                <Button
                  size="sm"
                  isDisabled={
                    !picked() ||
                    (!keepsOwn(pickedServer()) && !nameOk()) ||
                    !!busy()
                  }
                  onPress={() => void link()}
                >
                  <Show
                    when={busy() === "link"}
                    fallback={<Trans>Link server</Trans>}
                  >
                    <Trans>Linking…</Trans>
                  </Show>
                </Button>
              </Actions>
            </Show>
          </SettingsFormPanel>
        </Match>
      </Switch>

      <Show when={error()}>
        <SettingsFormPanel>
          <Refused role="alert" data-testid="official-error">
            {error()}
          </Refused>
        </SettingsFormPanel>
      </Show>
    </SettingsSection>
  );
}

const Muted = styled("p", {
  base: { margin: 0, color: "var(--z-fg-muted)", fontSize: "14px" },
});

const Refused = styled("p", {
  base: {
    margin: 0,
    color: "var(--z-danger)",
    fontSize: "13px",
    lineHeight: "20px",
  },
});

const Code = styled("span", {
  base: {
    fontFamily: "var(--fonts-monospace, monospace)",
    unicodeBidi: "isolate",
    color: "var(--z-fg-primary)",
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
  },
});

const Choices = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    marginBlockEnd: "12px",
  },
});

const Choice = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "44px",
    padding: "10px 14px",
    borderRadius: "var(--z-shape-card, calc(var(--z-radius, 10px) + 4px))",
    border: "1px solid var(--z-card-border, var(--z-border-soft))",
    background: "var(--z-card-bg)",
    cursor: "pointer",
    transition: "background-color 120ms ease, border-color 120ms ease",
    _motionReduce: { transition: "none" },
    _hover: { background: "var(--z-card-bg-hover)" },
    "&[data-checked='true']": {
      borderColor: "var(--z-border-strong)",
      background: "var(--z-nav-selected)",
    },
    "&:has(input:focus-visible)": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&[data-disabled='true']": {
      opacity: 0.6,
      cursor: "default",
      _hover: { background: "var(--z-card-bg)" },
    },
    "& input": {
      flexShrink: 0,
      width: "20px",
      height: "20px",
      margin: 0,
      accentColor: "var(--z-accent)",
      cursor: "inherit",
    },
  },
});

const ChoiceText = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});

const ChoiceName = styled("span", {
  base: {
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Hint = styled("span", {
  base: { fontSize: "12px", color: "var(--z-fg-muted)" },
});
