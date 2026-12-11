import { Match, Show, Switch, createResource, createSignal } from "solid-js";

import { Plural, Trans } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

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
 * The card a server tag opens (proposal 0025): the server's banner, icon,
 * name, description, member count and tag, and the way in: Join, Request
 * to join, Closed, or Open when you are in it already.
 */
export function ServerTagCard(props: {
  serverId: string;
  onNavigate?: () => void;
}) {
  const client = useClient();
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
                size={48}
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
              <Show when={read().description}>
                <Description dir="auto">{read().description}</Description>
              </Show>
              <Show when={read().member_count !== undefined}>
                <Meta>
                  <span>
                    <Icon name="users" size={14} />
                    <Plural
                      value={read().member_count!}
                      one="# member"
                      other="# members"
                    />
                  </span>
                </Meta>
              </Show>
              <Show when={error()}>
                <Problem role="alert">
                  <TranslatedError error={error()} />
                </Problem>
              </Show>
              <Switch>
                <Match when={cardAction(read(), state()) === "open"}>
                  <Button
                    size="sm"
                    variant="tonal"
                    data-testid="server-card-open"
                    onPress={open}
                  >
                    <Trans context="server-card-action">Open</Trans>
                  </Button>
                </Match>
                <Match when={cardAction(read(), state()) === "closed"}>
                  <Button
                    size="sm"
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
                    size="sm"
                    variant="tonal"
                    isDisabled
                    data-testid="server-card-requested"
                  >
                    <Trans>Request sent</Trans>
                  </Button>
                </Match>
                <Match when={cardAction(read(), state()) === "request"}>
                  <Button
                    size="sm"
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
                    size="sm"
                    variant="filled"
                    isDisabled={state() === "busy"}
                    data-testid="server-card-join"
                    onPress={() => void join()}
                  >
                    <Trans>Join</Trans>
                  </Button>
                </Match>
              </Switch>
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
    width: "280px",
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
    height: "64px",
    flexShrink: 0,
    backgroundColor:
      "color-mix(in srgb, var(--card-tone, var(--z-accent)) 35%, var(--z-popover-bg))",
    backgroundSize: "cover",
    backgroundPosition: "center",
  },
});

const Logo = styled("div", {
  base: {
    position: "absolute",
    top: "36px",
    insetInlineStart: "12px",
    padding: "4px",
    borderRadius: "16px",
    background: "var(--z-popover-bg)",
    lineHeight: 0,
  },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    padding: "32px 14px 14px",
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
    fontSize: "16px",
    fontWeight: 700,
    lineHeight: "22px",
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
    lineClamp: 3,
    overflowWrap: "anywhere",
  },
});

const Meta = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "4px 12px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-fg-muted)",
    "& span": { display: "inline-flex", alignItems: "center", gap: "4px" },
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
