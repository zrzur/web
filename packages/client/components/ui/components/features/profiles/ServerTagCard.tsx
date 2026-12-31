import { Match, Show, Switch, createResource, createSignal } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  type ServerProfile,
  serverFileUrl,
  serverTagApi,
} from "@revolt/client/serverTags";
import { Button } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

import { ServerFace } from "./ServerFace";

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
            <ServerFace
              look={{
                id: props.serverId,
                name: read().name,
                icon: serverFileUrl(media(), read().icon, "icons"),
                banner: serverFileUrl(media(), read().banner, "banners"),
                tag: read().tag,
                online: read().online_count,
                members: read().member_count,
                description: read().description,
                link: read().link,
                tags: read().tags,
              }}
              error={error()}
            >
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
            </ServerFace>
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

const Waiting = styled("p", {
  base: {
    margin: 0,
    padding: "16px",
    fontSize: "14px",
    color: "var(--z-fg-secondary)",
  },
});
