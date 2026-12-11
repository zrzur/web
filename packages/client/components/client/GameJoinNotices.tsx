import { createEffect, on, onCleanup, useContext } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import type { Client } from "@zrzur/sdk/solid";

import { SnackbarContext } from "@revolt/ui";
import {
  type GameJoin,
  type GameJoinRequest,
  answerJoinRequest,
  followJoin,
} from "@revolt/ui/components/features/gameInvites/gameInvites";

import { useClient } from ".";

type GameJoinEvent =
  | ({ type: "GameJoinRequest" } & GameJoinRequest)
  | { type: "GameJoinAnswer"; id: string; accepted: boolean; join?: GameJoin };

/**
 * Ask to Join (P7-08), the notices: someone asks to join your game (Accept;
 * closing the notice says no; it goes by itself when the request expires),
 * and the answer to your own request (accepted: the desktop app takes you
 * into the game or starts it). Nothing is kept: the server holds a request
 * for two minutes, and a join secret is handed straight to the desktop app.
 */
export function GameJoinNotices() {
  const client = useClient();
  const snackbar = useContext(SnackbarContext);
  const { t } = useLingui();

  function name(current: Client, userId: string): string {
    const user = current.users.get(userId);
    return user?.displayName ?? user?.username ?? t`Someone`;
  }

  function request(current: Client, event: GameJoinRequest) {
    if (!snackbar) return;
    let answered = false;
    const answer = (accept: boolean) => {
      if (answered) return;
      answered = true;
      void answerJoinRequest(current, event, accept).catch(() =>
        snackbar.show({
          message: t`The request expired before your answer.`,
        }),
      );
    };
    const left = new Date(event.expires_at).getTime() - Date.now();
    const id = snackbar.show({
      message: t`${name(current, event.user)} asks to join your game ${event.game.name}`,
      messageLine: 2,
      action: t`Accept`,
      closeable: true,
      closeOnAction: true,
      onAction: () => answer(true),
      onClose: () => answer(false),
    });
    // an expired request is no longer yours to answer
    const timer = setTimeout(
      () => {
        answered = true;
        snackbar.dismiss(id);
      },
      Math.max(0, left),
    );
    onCleanup(() => clearTimeout(timer));
  }

  async function answered(
    event: Extract<GameJoinEvent, { type: "GameJoinAnswer" }>,
  ) {
    if (!snackbar) return;
    if (!event.accepted || !event.join) {
      snackbar.show({ message: t`Your request to join was declined.` });
      return;
    }
    const game = event.join.game.name;
    const outcome = await followJoin(event.join);
    snackbar.show({
      message:
        outcome === "sent"
          ? t`You're in: sent to ${game}.`
          : outcome === "launched"
            ? t`You're in: opening ${game}…`
            : t`You're in. Start ${game} and join through its friends list.`,
    });
  }

  createEffect(
    on(
      () => client(),
      (current) => {
        if (!current) return;
        const listener = (event: GameJoinEvent) => {
          if (event.type === "GameJoinRequest") request(current, event);
          else void answered(event);
        };
        current.on("gameJoinEvent", listener as never);
        onCleanup(() =>
          current.removeListener("gameJoinEvent", listener as never),
        );
      },
    ),
  );

  return null;
}
