import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useNavigate } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { Button } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { LiveDot } from "./parts";
import { serverPerks } from "./serverSettings";
import type { Tournament } from "./tournamentApi";

/**
 * Whether the commentary room is on air: switched on, its voice room made,
 * and (for a match) pointed at that match
 */
export function commentaryLive(tournament: Tournament, match?: string) {
  const commentary = tournament.commentary;
  if (!commentary?.enabled || !commentaryChannel(tournament)) return false;
  if (tournament.status !== "Running") return false;
  return match === undefined || commentary.match === match;
}

/** The commentary voice room, while it exists */
export function commentaryChannel(tournament: Tournament) {
  return tournament.commentary_channel ?? tournament.commentary?.channel;
}

/** Whether the room has no seat left for one more listener */
export function roomFull(
  listeners: number | undefined,
  inRoom: number,
  commentators: number,
) {
  return listeners !== undefined && inRoom - commentators >= listeners;
}

/**
 * "Live commentary" with a Listen button: on the bracket, on the match
 * being commented on and on Discover's live row. Listening joins the voice
 * room; the room gives listeners no Speak right, so the call never opens
 * the microphone and its mic button stays off. The room's own chat is where
 * listeners react.
 */
export function CommentaryBadge(props: {
  tournament: Tournament;
  /** Only when the room comments on this match */
  match?: string;
  compact?: boolean;
}) {
  const { t } = useLingui();
  const client = useClient();
  const voice = useVoice();
  const navigate = useNavigate();

  const channel = () => {
    const id = commentaryChannel(props.tournament);
    return id ? client().channels.get(id) : undefined;
  };
  const listening = () => !!channel() && voice.channel()?.id === channel()!.id;
  const full = () =>
    !listening() &&
    roomFull(
      serverPerks(client(), props.tournament.server).tournament_listeners,
      channel()?.voiceParticipants.size ?? 0,
      props.tournament.commentary?.commentators?.length ?? 0,
    );

  const listen = () => {
    const room = channel();
    if (!room || full()) return;
    if (!listening()) void voice.connect(room);
    navigate(`/server/${props.tournament.server}/channel/${room.id}`);
  };

  return (
    <Show when={commentaryLive(props.tournament, props.match)}>
      <Badge
        data-testid="commentary-badge"
        data-compact={props.compact ? "" : undefined}
      >
        <LiveDot aria-hidden="true" />
        <Icon name="microphone" size={16} />
        <span>{t`Live commentary`}</span>
        <Show when={channel()}>
          <Button
            size="xs"
            variant={full() ? "tonal" : "filled"}
            isDisabled={full()}
            data-testid="commentary-listen"
            onPress={listen}
          >
            <Icon name="headphones" size={14} />
            {full() ? t`Room full` : listening() ? t`Listening` : t`Listen`}
          </Button>
        </Show>
      </Badge>
    </Show>
  );
}

const Badge = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
    padding: "6px 6px 6px 10px",
    _rtl: { padding: "6px 10px 6px 6px" },
    borderRadius: "999px",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    fontSize: "13px",
    fontWeight: 600,
    "--z-icon-color": "var(--z-fg-secondary)",
    "&[data-compact]": { fontSize: "12px", padding: "2px 2px 2px 8px" },
  },
});
