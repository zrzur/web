import { For, Match, Show, Switch, createMemo, createSignal } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { useMutation, useQuery } from "@tanstack/solid-query";
import {
  JoinRequestCreated,
  PublicChannelInvite,
  ServerPublicInvite,
} from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";
import { visuallyHidden } from "styled-system/patterns";

import { useClient } from "@revolt/client";
import { serverFileUrl } from "@revolt/client/serverTags";
import { interfaceDirection } from "@revolt/i18n/bidi";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import { Button } from "@revolt/ui/components/design";

import { type ServerLook, ServerFace } from "../../profiles/ServerFace";

import { inviteCodes } from "./inviteCodes";

interface Props {
  code: string;
}

/** What the answer says beyond the library's class (servers from 27.1) */
type Seen = Partial<
  Record<"server_icon" | "server_banner", Parameters<typeof serverFileUrl>[1]>
> & {
  server_description?: string;
  server_tags?: string[];
  server_tag?: ServerLook["tag"];
  online_count?: number;
};

/** The invitations of a message, a card for each, under its text */
export function InviteCards(props: { content: string | undefined }) {
  const instance = useInstance();
  const codes = createMemo(() =>
    inviteCodes(props.content, {
      appOrigins: [instance.origin, window.location.origin],
    }),
  );
  return (
    <Show when={codes().length}>
      <Stack>
        <For each={codes()}>{(code) => <Invite code={code} />}</For>
      </Stack>
    </Show>
  );
}

const Stack = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    marginBlock: "4px",
  },
});

/**
 * Card for a server invite link posted in chat: the server, its members and
 * Join. An expired or unknown code says so; a server you are in opens.
 */
export function Invite(props: Props) {
  const client = useClient();
  const navigate = useNavigate();
  const { showError } = useModals();

  const query = useQuery(() => ({
    // apart from other readers of the invite: this one keeps the answer too
    queryKey: ["invite-card", props.code],
    queryFn: () =>
      client()
        .api.get(`/invites/${props.code as ""}`)
        .then((answer) => ({
          invite: PublicChannelInvite.from(client(), answer),
          seen: answer as unknown as Seen,
        })),

    retry: false,
    refetchInterval: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  }));

  const server = () => {
    const invite = query.data?.invite;
    return invite instanceof ServerPublicInvite ? invite : undefined;
  };
  const seen = () => query.data?.seen;
  const member = () => {
    const invite = server();
    return !!invite && !!client().servers?.has(invite.serverId);
  };

  const [requested, setRequested] = createSignal(false);
  const needsApproval = () => server()?.serverAccess === "Approval";

  const join = useMutation(() => ({
    mutationFn: () => server()!.join(),
    onSuccess(joined) {
      navigate(joined.path);
    },
    onError(error) {
      // a private server records a request instead of a membership
      if (error instanceof JoinRequestCreated) setRequested(true);
      else showError(error);
    },
  }));

  const media = () => client().configuration?.features.autumn.url;

  return (
    <Base
      data-invite-card
      data-state={state(query, server, member)}
      dir={interfaceDirection()}
    >
      <Switch
        fallback={
          // the card's own shape, so that nothing below it moves far
          <Waiting role="status">
            <Band />
            <Mark />
            <Bar style={{ width: "150px", height: "20px" }} />
            <Bar style={{ width: "190px" }} />
            <Bar style={{ width: "90px" }} />
            <Bar data-button />
            <span class={visuallyHidden()}>
              <Trans>Loading…</Trans>
            </span>
          </Waiting>
        }
      >
        <Match when={query.isError}>
          <Words>
            <strong>
              <Trans>Invalid invite</Trans>
            </strong>
            <span>
              <Trans>This invite has expired or doesn't exist.</Trans>
            </span>
          </Words>
        </Match>
        <Match when={server()}>
          {(invite) => (
            <ServerFace
              details
              look={{
                id: invite().serverId,
                name: invite().serverName,
                icon: serverFileUrl(media(), seen()?.server_icon, "icons"),
                banner: serverFileUrl(
                  media(),
                  seen()?.server_banner,
                  "banners",
                ),
                tag: seen()?.server_tag,
                online: seen()?.online_count,
                members: invite().memberCount,
                description: seen()?.server_description,
                tags: seen()?.server_tags,
              }}
            >
              <Switch
                fallback={
                  <Button
                    size="md"
                    isDisabled={join.isPending}
                    onPress={() => join.mutate()}
                  >
                    {needsApproval() ? (
                      <Trans>Request to join</Trans>
                    ) : (
                      <Trans>Join</Trans>
                    )}
                  </Button>
                }
              >
                <Match when={member()}>
                  <Button
                    size="md"
                    onPress={() =>
                      navigate(client().servers.get(invite().serverId)!.path)
                    }
                  >
                    <Trans>Go to server</Trans>
                  </Button>
                </Match>
                <Match when={requested()}>
                  <Button size="md" variant="tonal" isDisabled>
                    <Trans>Requested</Trans>
                  </Button>
                </Match>
              </Switch>
            </ServerFace>
          )}
        </Match>
        <Match when={query.data}>
          {/* an invite of another kind: the invite page shows it */}
          <Words>
            <strong>
              <Trans>Invite link</Trans>
            </strong>
            <span>
              <Trans>Open this invite to see where it leads.</Trans>
            </span>
            <Button
              size="md"
              variant="tonal"
              onPress={() => navigate(`/invite/${props.code}`)}
            >
              <Trans>Open invite</Trans>
            </Button>
          </Words>
        </Match>
      </Switch>
    </Base>
  );
}

/** For tests and styling: what the card shows */
function state(
  query: { isError: boolean; data?: unknown },
  server: () => ServerPublicInvite | undefined,
  member: () => boolean,
) {
  if (query.isError) return "invalid";
  if (server()) return member() ? "member" : "join";
  return query.data ? "other" : "loading";
}

/** One width with the card of a server's tag */
const Base = styled("div", {
  base: {
    "--server-card-bg": "var(--z-box-bg)",
    position: "relative",
    width: "320px",
    maxWidth: "100%",
    overflow: "hidden",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    color: "var(--z-fg-primary)",
    _phone: { width: "100%" },
  },
});

/** A card that has only words to say */
const Words = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "16px",
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    "& strong": {
      fontSize: "16px",
      lineHeight: "22px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
    "& button": { marginBlockStart: "10px", width: "100%" },
  },
});

const tint = "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)";

const Waiting = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "0 16px 16px",
  },
});

const Band = styled("div", {
  base: {
    height: "112px",
    marginInline: "-16px",
    marginBlockEnd: "36px",
    background: tint,
  },
});

const Mark = styled("div", {
  base: {
    position: "absolute",
    top: "73px",
    insetInlineStart: "19px",
    width: "72px",
    height: "72px",
    borderRadius: "22px",
    background: `linear-gradient(${tint}, ${tint}), var(--z-box-bg)`,
    boxShadow: "0 0 0 5px var(--z-box-bg)",
  },
});

const Bar = styled("div", {
  base: {
    height: "14px",
    borderRadius: "6px",
    background: tint,
    "&[data-button]": {
      height: "40px",
      borderRadius: "10px",
      marginBlockStart: "8px",
    },
  },
});
