import { Match, Show, Switch, createResource, createSignal } from "solid-js";

import { Plural, Trans } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { cachedTeam, noteTeam } from "@revolt/client/teamTags";
import {
  type TeamRequest,
  teamApi,
  teamFileUrl,
  teamLimits,
} from "@revolt/client/teams";
import { TranslatedError } from "@revolt/i18n/errors";
import { Button } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

import { TeamArt } from "./TeamArt";
import { TeamAvatar } from "./TeamAvatar";
import { TeamTag } from "./TeamTag";

/**
 * The small card a team tag opens: the team's banner, logo, name and tag,
 * its members and whether it recruits, and the way in: Join (an invite to
 * you), Apply (it recruits), or its page.
 */
export function TeamTagCard(props: {
  teamId: string;
  onNavigate?: () => void;
}) {
  const client = useClient();
  let navigate: ((to: string) => void) | undefined;
  try {
    navigate = useNavigate();
  } catch {
    navigate = undefined;
  }

  const team = () => cachedTeam(client(), props.teamId);
  const limits = () => teamLimits(team() ?? undefined);
  const me = () => client().user?.id;
  const [requests] = createResource(
    () => props.teamId,
    (id) =>
      teamApi(client())
        .myRequests()
        .then((list) =>
          list.filter(
            (request) => request.team === id && request.status === "Pending",
          ),
        )
        .catch(() => [] as TeamRequest[]),
  );
  const invite = () => requests()?.find((request) => request.kind === "Invite");
  const member = () => !!team()?.chat || team()?.captain === me();

  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  const open = (to = `/team/${props.teamId}`) => {
    props.onNavigate?.();
    // the floating layer closes on any press outside it
    document.dispatchEvent(new Event("pointerdown"));
    navigate?.(to);
  };

  async function join() {
    setBusy(true);
    setError(undefined);
    try {
      await teamApi(client()).acceptInvite(invite()!._id);
      noteTeam(await teamApi(client()).get(props.teamId));
      open();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const media = () => client().configuration?.features.autumn.url;

  return (
    <Card
      role="dialog"
      aria-label={team()?.name}
      data-testid="team-tag-card"
      onClick={(event) => event.stopPropagation()}
    >
      <Show
        when={team()}
        fallback={
          <Waiting role="status">
            <Show when={team() === null} fallback={<Trans>Loading…</Trans>}>
              <Trans>This team can't be seen.</Trans>
            </Show>
          </Waiting>
        }
      >
        {(read) => (
          <>
            <Top>
              <TeamArt
                team={read()}
                colourAllowed={limits().tag_colour}
                banner={
                  limits().banner
                    ? teamFileUrl(media(), read().banner, "banners")
                    : undefined
                }
              />
            </Top>
            <Logo>
              <TeamAvatar
                team={read()}
                url={teamFileUrl(media(), read().logo, "icons")}
                size={48}
                colourAllowed={limits().tag_colour}
              />
            </Logo>
            <Body>
              <Name>
                <bdi dir="auto">{read().name}</bdi>
                <Show when={limits().tag}>
                  <TeamTag
                    team={{
                      ...read(),
                      tag_colour: limits().tag_colour
                        ? read().tag_colour
                        : undefined,
                      tag_badge: limits().badge ? read().tag_badge : undefined,
                    }}
                    inert
                  />
                </Show>
              </Name>
              <Meta>
                <Show when={read().member_count !== undefined}>
                  <span>
                    <Icon name="users" size={14} />
                    <Plural
                      value={read().member_count!}
                      one="# member"
                      other="# members"
                    />
                  </span>
                </Show>
                <Show when={read().recruiting.open}>
                  <span data-tone="open">
                    <Icon name="megaphone" size={14} />
                    <Trans>Recruiting</Trans>
                  </span>
                </Show>
              </Meta>
              <Show when={error()}>
                <Problem role="alert">
                  <TranslatedError error={error()} />
                </Problem>
              </Show>
              <Switch
                fallback={
                  <Button
                    size="sm"
                    variant="tonal"
                    data-testid="team-card-open"
                    onPress={() => open()}
                  >
                    <Trans>View team</Trans>
                  </Button>
                }
              >
                <Match when={member()}>
                  <Button
                    size="sm"
                    variant="tonal"
                    data-testid="team-card-open"
                    onPress={() => open()}
                  >
                    <Trans>View team</Trans>
                  </Button>
                </Match>
                <Match when={invite()}>
                  <Button
                    size="sm"
                    variant="filled"
                    isDisabled={busy()}
                    data-testid="team-card-join"
                    onPress={() => void join()}
                  >
                    <Trans>Join</Trans>
                  </Button>
                </Match>
                <Match when={read().recruiting.open}>
                  <Button
                    size="sm"
                    variant="filled"
                    data-testid="team-card-apply"
                    onPress={() => open(`/team/${props.teamId}?apply=1`)}
                  >
                    <Trans>Apply to join</Trans>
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

const Top = styled("div", {
  base: { position: "relative", height: "64px", flexShrink: 0 },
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
    "& [data-tone=open]": {
      color: "var(--z-success, var(--z-fg-primary))",
      "--z-icon-color": "currentColor",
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

const Problem = styled("p", {
  base: { margin: 0, fontSize: "13px", color: "var(--z-danger)" },
});
