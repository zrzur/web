import { For, Show, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import type { User } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  ProfileSection,
  chip,
} from "@revolt/ui/components/features/profiles/ProfileCard";
import { Icon } from "@revolt/ui/icons/Icon";

import { useTournamentLabels } from "./labels";
import { tournamentsAvailable } from "./serverSettings";
import {
  type ProfileEntry,
  tournamentApi,
  tournamentHref,
} from "./tournamentApi";

/** Entries shown on the card (the full profile shows every one sent) */
const ON_CARD = 3;

/**
 * Tournaments a person took part in and the ones they won: trophies of the
 * server that ran them, not Zrzur badges. The server sends only what the
 * viewer may see (public tournaments, or of a server they are in), and
 * nothing when the profile is private.
 */
export default function ProfileTournaments(props: {
  user: User;
  full?: boolean;
  onClose?: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const labels = useTournamentLabels();

  const [answer] = createResource(
    () => (tournamentsAvailable(client()) ? props.user.id : undefined),
    (id) =>
      tournamentApi(client())
        .profile(id)
        .catch(() => ({ entries: [], trophies: [] })),
  );

  const entries = () =>
    (answer()?.entries ?? []).slice(0, props.full ? undefined : ON_CARD);
  const trophies = () => answer()?.trophies ?? [];

  const open = (entry: ProfileEntry) => {
    if (!entry.server || !entry.tournament) return;
    props.onClose?.();
    navigate(tournamentHref(client(), entry.server, entry.tournament));
  };

  const result = (entry: ProfileEntry) =>
    entry.champion
      ? t`Champion`
      : entry.mvp
        ? t`MVP`
        : entry.result
          ? labels.participantStatus(entry.result)
          : entry.status
            ? labels.status(entry.status)
            : undefined;

  return (
    <Show when={trophies().length || entries().length}>
      <ProfileSection
        title={<Trans>Tournaments</Trans>}
        label={t`Tournaments and trophies`}
      >
        <Show when={trophies().length}>
          <Trophies data-testid="profile-trophies">
            <For each={trophies()}>
              {(trophy) => (
                <button
                  type="button"
                  class={chip()}
                  title={trophy.game}
                  disabled={!trophy.server}
                  onClick={() => open(trophy)}
                >
                  <Icon name={trophy.champion ? "trophy" : "star"} size={14} />
                  <span dir="auto">
                    {trophy.champion || !trophy.mvp
                      ? trophy.name
                      : t`MVP · ${trophy.name}`}
                  </span>
                </button>
              )}
            </For>
          </Trophies>
        </Show>
        <Show when={entries().length}>
          <Entries data-testid="profile-tournaments">
            <For each={entries()}>
              {(entry) => (
                <li>
                  <button
                    type="button"
                    disabled={!entry.server}
                    onClick={() => open(entry)}
                  >
                    <span dir="auto">
                      <strong>{entry.name}</strong>
                      <Show when={entry.game}>
                        <small>{entry.game}</small>
                      </Show>
                      <Show when={entry.team}>
                        <small>
                          <Trans>
                            Team <bdi>{entry.team}</bdi>
                          </Trans>
                        </small>
                      </Show>
                    </span>
                    <Show when={result(entry)}>
                      <em data-champion={entry.champion ? "" : undefined}>
                        {result(entry)}
                      </em>
                    </Show>
                  </button>
                </li>
              )}
            </For>
          </Entries>
        </Show>
      </ProfileSection>
    </Show>
  );
}

const Trophies = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    "--z-icon-color": "var(--z-warning, currentColor)",
  },
});

const Entries = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    "& button": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "8px",
      width: "100%",
      minHeight: "36px",
      padding: "4px 8px",
      marginInline: "-8px",
      boxSizing: "content-box",
      border: "none",
      borderRadius: "var(--z-radius-sm, 6px)",
      background: "transparent",
      color: "var(--profile-ink, var(--z-fg-primary))",
      font: "inherit",
      fontSize: "13px",
      textAlign: "start",
      cursor: "pointer",
      _hover: { background: "var(--z-nav-hover)" },
      _focusVisible: { outline: "2px solid var(--z-focus)" },
      _disabled: { cursor: "default", background: "transparent" },
    },
    "& button > span": {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "baseline",
      gap: "0 8px",
      minWidth: 0,
    },
    "& strong": { fontWeight: 600, overflowWrap: "anywhere" },
    "& small": {
      fontSize: "12px",
      color: "var(--profile-muted, var(--z-fg-secondary))",
    },
    "& em": {
      flexShrink: 0,
      fontStyle: "normal",
      fontSize: "12px",
      color: "var(--profile-muted, var(--z-fg-secondary))",
    },
    "& em[data-champion]": { fontWeight: 600, color: "inherit" },
  },
});
