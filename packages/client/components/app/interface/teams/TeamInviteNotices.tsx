import { onCleanup, onMount } from "solid-js";

import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import { onTeamEvent } from "@revolt/client/teamTags";
import { type TeamRequest, teamApi } from "@revolt/client/teams";
import { useNavigate } from "@revolt/routing";
import { useSnackbar } from "@revolt/ui";

import { nameOf, personOf } from "./people";

/**
 * Team invites, as they arrive (proposal 0008): a notice in the app with a
 * way to the invite, and a system notification when the window is hidden.
 * Invites that came while the app was closed are counted once on start.
 * Answers to your own applications are told the same way. Mounted once.
 */
export function TeamInviteNotices() {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const told = new Set<string>();

  const notify = (title: string, body: string, tag: string, go: () => void) => {
    if (
      !document.hidden ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    )
      return;
    try {
      const notice = new Notification(title, { body, tag });
      notice.onclick = () => {
        window.focus();
        go();
      };
    } catch {
      // phones allow notifications only from the service worker: the notice
      // in the app is enough there
    }
  };

  const teamName = async (request: TeamRequest) =>
    request.team_info?.name ??
    (await teamApi(client())
      .get(request.team)
      .then((team) => team.name)
      .catch(() => t`a team`));

  async function tell(request: TeamRequest) {
    const me = client().user?.id;
    if (
      !me ||
      request.user !== me ||
      told.has(`${request._id}:${request.status}`)
    )
      return;
    told.add(`${request._id}:${request.status}`);
    const name = await teamName(request);
    const go = () => navigate("/teams");

    if (request.kind === "Invite" && request.status === "Pending") {
      const by = nameOf(personOf(client(), request.by), t`Someone`);
      const text = t`${by} invited you to the team ${name}.`;
      snackbar.show({
        message: text,
        messageLine: 2,
        action: t`View invite`,
        onAction: go,
        closeable: true,
        closeOnAction: true,
      });
      notify(t`Team invite`, text, `team-request-${request._id}`, go);
      return;
    }
    if (request.kind === "Application" && request.status === "Accepted") {
      const text = t`You're now in the team ${name}.`;
      const open = () => navigate(`/team/${request.team}`);
      snackbar.show({
        message: text,
        action: t`Open team`,
        onAction: open,
        closeable: true,
        closeOnAction: true,
      });
      notify(t`Team`, text, `team-request-${request._id}`, open);
      return;
    }
    if (request.kind === "Application" && request.status === "Refused") {
      const text = request.reason
        ? t`${name} said no to your application: ${request.reason}`
        : t`${name} said no to your application.`;
      snackbar.show({ message: text, messageLine: 2, closeable: true });
    }
  }

  onCleanup(
    onTeamEvent((event) => {
      if (event.kind === "request" && event.request) void tell(event.request);
    }),
  );

  // what came while the app was closed: one notice for all of it
  onMount(async () => {
    try {
      const pending = (await teamApi(client()).myRequests()).filter(
        (request) =>
          request.kind === "Invite" &&
          request.status === "Pending" &&
          request.user === client().user?.id,
      );
      for (const request of pending) told.add(`${request._id}:Pending`);
      if (pending.length === 1) {
        told.delete(`${pending[0]._id}:Pending`);
        void tell(pending[0]);
      } else if (pending.length > 1)
        snackbar.show({
          message: t`${plural(pending.length, {
            one: "You have # team invite.",
            other: "You have # team invites.",
          })}`,
          action: t`View invites`,
          onAction: () => navigate("/teams"),
          closeable: true,
          closeOnAction: true,
        });
    } catch {
      // an older server without teams: nothing to tell
    }
  });

  return null;
}
