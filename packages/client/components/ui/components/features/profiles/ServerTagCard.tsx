import {
  For,
  Match,
  Show,
  Switch,
  createResource,
  createSignal,
} from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";
import { decodeTime } from "ulid";

import { useClient } from "@revolt/client";
import {
  type ServerProfile,
  serverFileUrl,
  serverTagApi,
} from "@revolt/client/serverTags";
import { TranslatedError } from "@revolt/i18n/errors";
import { Avatar, Button } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

import { ServerTag } from "./ServerTag";

/** Where the card's button stands */
export type JoinState = "idle" | "busy" | "requested" | "closed";

/**
 * What the card offers: Open (you are in it), Closed (Locked, or refused),
 * Request to join (it takes join requests), else Join
 */
export function cardAction(
  profile: Pick<ServerProfile, "member" | "access">,
  state: JoinState,
): "open" | "closed" | "requested" | "request" | "join" {
  if (profile.member) return "open";
  if (state === "closed" || profile.access === "Locked") return "closed";
  if (state === "requested") return "requested";
  if (profile.access === "Approval") return "request";
  return "join";
}

/**
 * The card a server tag opens (proposal 0025), laid out as Discord's: the
 * banner, a large icon over its edge, the name with its tag, who is online
 * and how many members, since when it exists, its description, link and
 * Discover keywords, and the way in across the card: Join, Request to
 * join, Closed, or Open when you are in it already.
 */
export function ServerTagCard(props: {
  serverId: string;
  onNavigate?: () => void;
}) {
  const client = useClient();
  const { i18n } = useLingui();
  let navigate: ((to: string) => void) | undefined;
  try {
    navigate = useNavigate();
  } catch {
    navigate = undefined;
  }

  const [profile] = createResource(
    () => props.serverId,
    (id) =>
      serverTagApi(client())
        .profile(id)
        .catch(() => null),
  );

  const [state, setState] = createSignal<JoinState>("idle");
  const [error, setError] = createSignal<unknown>();
  const media = () => client().configuration?.features.autumn.url;
  // a server's id carries the time it was made
  const since = () => {
    try {
      return new Intl.DateTimeFormat(i18n().locale, {
        month: "short",
        year: "numeric",
      }).format(new Date(decodeTime(props.serverId)));
    } catch {
      return "";
    }
  };

  const open = () => {
    props.onNavigate?.();
    // the floating layer closes on any press outside it
    document.dispatchEvent(new Event("pointerdown"));
    navigate?.(`/server/${props.serverId}`);
  };

  async function join() {
    setState("busy");
    setError(undefined);
    try {
      const result = (await client().api.post(
        `/invites/${props.serverId as ""}`,
      )) as { type?: string } | undefined;
      if (result?.type === "JoinRequest") return setState("requested");
      setState("idle");
      open();
    } catch (err) {
      if (/Locked|Banned/.test(JSON.stringify(err ?? ""))) setState("closed");
      else {
        setState("idle");
        setError(err);
      }
    }
  }

  return (
    <Card
      role="dialog"
      aria-label={profile()?.name}
      data-testid="server-tag-card"
      onClick={(event) => event.stopPropagation()}
    >
      <Show
        when={profile()}
        fallback={
          <Waiting role="status">
            <Show when={profile() === null} fallback={<Trans>Loading…</Trans>}>
              <Trans>This server can't be seen.</Trans>
            </Show>
          </Waiting>
        }
      >
        {(read) => (
          <>
            <Top
              style={{
                "background-image": serverFileUrl(
                  media(),
                  read().banner,
                  "banners",
                )
                  ? `url("${serverFileUrl(media(), read().banner, "banners")}")`
                  : undefined,
                "--card-tone": read().tag?.colour || undefined,
              }}
            />
            <Logo>
              <Avatar
                size={72}
                shape="rounded-square"
                src={serverFileUrl(media(), read().icon, "icons")}
                fallback={read().name}
              />
            </Logo>
            <Body>
              <Name>
                <bdi dir="auto">{read().name}</bdi>
                <Show when={read().tag}>
                  {(tag) => <ServerTag look={tag()} inert />}
                </Show>
              </Name>
              <Meta>
                <Show when={read().online_count !== undefined}>
                  <span data-testid="server-card-online">
                    <Dot data-online />
                    <Plural
                      value={read().online_count!}
                      one="# online"
                      other="# online"
                    />
                  </span>
                </Show>
                <Show when={read().member_count !== undefined}>
                  <span data-testid="server-card-members">
                    <Dot />
                    <Plural
                      value={read().member_count!}
                      one="# member"
                      other="# members"
                    />
                  </span>
                </Show>
              </Meta>
              <Show when={since()}>
                <Since data-testid="server-card-since">
                  <Trans>Since {since()}</Trans>
                </Since>
              </Show>
              <Show when={read().description}>
                <Description dir="auto">{read().description}</Description>
              </Show>
              <Show when={read().link || read().tags?.length}>
                <Chips data-testid="server-card-chips">
                  <Show when={read().link}>
                    <span dir="ltr">
                      <Icon name="link" size={12} />
                      zrzur.cc/{read().link}
                    </span>
                  </Show>
                  <For each={read().tags ?? []}>
                    {(tag) => <span dir="auto">{tag}</span>}
                  </For>
                </Chips>
              </Show>
              <Show when={error()}>
                <Problem role="alert">
                  <TranslatedError error={error()} />
                </Problem>
              </Show>
              <Action>
                <Switch>
                  <Match when={cardAction(read(), state()) === "open"}>
                    <Button
                      size="md"
                      variant="tonal"
                      data-testid="server-card-open"
                      onPress={open}
                    >
                      <Trans context="server-card-action">Open</Trans>
                    </Button>
                  </Match>
                  <Match when={cardAction(read(), state()) === "closed"}>
                    <Button
                      size="md"
                      variant="tonal"
                      isDisabled
                      data-testid="server-card-closed"
                    >
                      <Icon name="lock-simple" size={14} />
                      <Trans context="server-access">Closed</Trans>
                    </Button>
                  </Match>
                  <Match when={cardAction(read(), state()) === "requested"}>
                    <Button
                      size="md"
                      variant="tonal"
                      isDisabled
                      data-testid="server-card-requested"
                    >
                      <Trans>Request sent</Trans>
                    </Button>
                  </Match>
                  <Match when={cardAction(read(), state()) === "request"}>
                    <Button
                      size="md"
                      variant="filled"
                      isDisabled={state() === "busy"}
                      data-testid="server-card-request"
                      onPress={() => void join()}
                    >
                      <Trans>Request to join</Trans>
                    </Button>
                  </Match>
                  <Match when={cardAction(read(), state()) === "join"}>
                    <Button
                      size="md"
                      variant="filled"
                      isDisabled={state() === "busy"}
                      data-testid="server-card-join"
                      onPress={() => void join()}
                    >
                      <Trans>Join</Trans>
                    </Button>
                  </Match>
                </Switch>
              </Action>
            </Body>
          </>
        )}
      </Show>
    </Card>
  );
}

const Card = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    width: "320px",
    maxWidth: "calc(100vw - 24px)",
    overflow: "hidden",
    color: "var(--z-fg-primary)",
    background: "var(--z-float-sheen, none), var(--z-popover-bg)",
    border: "1px solid var(--z-popover-border)",
    borderRadius: "14px",
    boxShadow: "var(--z-popover-lift)",
    _phone: {
      width: "auto",
      minWidth: "100vw",
      marginInline: "-8px",
      marginBlockEnd: "calc(-12px - var(--z-safe-bottom))",
      paddingBlockEnd: "var(--z-safe-bottom)",
      border: "none",
      borderRadius: "14px 14px 0 0",
      boxShadow: "none",
    },
  },
});

/** The banner, or a calm band in the tag's colour */
const Top = styled("div", {
  base: {
    position: "relative",
    height: "112px",
    flexShrink: 0,
    // no banner: a gradient in the tag's colour, as the settings preview
    backgroundImage:
      "linear-gradient(135deg, color-mix(in srgb, var(--card-tone, var(--z-accent)) 55%, var(--z-popover-bg)), color-mix(in srgb, var(--card-tone, var(--z-accent)) 18%, var(--z-popover-bg)))",
    backgroundSize: "cover",
    backgroundPosition: "center",
  },
});

const Logo = styled("div", {
  base: {
    position: "absolute",
    top: "68px",
    insetInlineStart: "14px",
    padding: "5px",
    borderRadius: "20px",
    background: "var(--z-popover-bg)",
    lineHeight: 0,
  },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "6px",
    padding: "44px 16px 16px",
  },
});

const Name = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    "--team-tag-space": "0px",
    minWidth: 0,
    maxWidth: "100%",
    fontSize: "18px",
    fontWeight: 700,
    lineHeight: "24px",
    "& bdi": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const Description = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    lineClamp: 2,
    marginBlockStart: "4px",
    overflowWrap: "anywhere",
  },
});

const Meta = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "4px 14px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
    "& span": { display: "inline-flex", alignItems: "center", gap: "6px" },
  },
});

/** Online (green) or members (grey), as Discord marks them */
const Dot = styled("i", {
  base: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    background: "var(--z-fg-muted)",
    "&[data-online]": { background: "var(--z-status-success)" },
  },
});

const Since = styled("span", {
  base: { fontSize: "13px", color: "var(--z-fg-muted)" },
});

/** The link and Discover keywords, as pills */
const Chips = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    marginBlockStart: "6px",
    "& span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      maxWidth: "100%",
      padding: "3px 10px",
      borderRadius: "999px",
      border: "1px solid var(--z-border-soft)",
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-secondary)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      "--z-icon-color": "var(--z-fg-muted)",
    },
  },
});

/** The way in, across the card */
const Action = styled("div", {
  base: {
    alignSelf: "stretch",
    marginBlockStart: "10px",
    display: "grid",
    "& > *": { width: "100%", justifyContent: "center" },
  },
});

const Waiting = styled("p", {
  base: {
    margin: 0,
    padding: "16px",
    fontSize: "14px",
    color: "var(--z-fg-secondary)",
  },
});

const Problem = styled("p", {
  base: { margin: 0, fontSize: "13px", color: "var(--z-danger)" },
});
