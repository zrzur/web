import {
  For,
  Match,
  Show,
  Switch,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useQueryClient } from "@tanstack/solid-query";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import {
  Button,
  Checkbox,
  CircularProgress,
  Column,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import { SteamTile } from "@revolt/ui/components/features/profiles/SteamTile";
import { Icon } from "@revolt/ui/icons/Icon";

import { BlueskyCard } from "./BlueskyCard";
import { DiscordCard } from "./DiscordCard";
import {
  ConsentLabel,
  MayReveal,
  ServiceCards,
  SignInStuck,
  UsTransfer,
} from "./ServiceCards";
import {
  type LinkedAccount,
  type LinkedAccounts,
  STEAM_CONSENT_VERSION,
  connectionsApi,
} from "./connectionsApi";
import { leaveForSignIn } from "./leaveForSignIn";

/**
 * Accounts on other services shown on the profile. Steam for now: the person
 * signs in on Steam's own page, checks a preview, then chooses to show it.
 * Hiding and disconnecting take one press each.
 */
export function Connections() {
  const client = useClient();
  const [data, setData] = createSignal<LinkedAccounts>();
  const [failure, setFailure] = createSignal<unknown>();

  async function load() {
    setFailure(undefined);
    try {
      setData(await connectionsApi.list(client()));
    } catch (error) {
      setFailure(error);
    }
  }

  onMount(load);

  const offeredDiscord = () => {
    const discord = data()?.discord;
    return discord?.available || discord?.account ? discord : undefined;
  };

  const setAccount = (account?: LinkedAccount) =>
    setData((current) =>
      current
        ? { ...current, steam: { available: current.steam.available, account } }
        : current,
    );

  return (
    <Column gap="lg">
      <Switch fallback={<CircularProgress />}>
        <Match when={failure()}>
          <Failure role="alert">
            <span>
              <Trans>We could not load your connections.</Trans>{" "}
              <TranslatedError error={failure()} />
            </span>
            <div>
              <Button variant="outlined" onPress={load}>
                <Trans>Try again</Trans>
              </Button>
            </div>
          </Failure>
        </Match>
        <Match when={data()}>
          {(list) => (
            <Show
              when={list().steam.account}
              fallback={<SteamConnect available={list().steam.available} />}
            >
              {(account) => (
                <SteamLinked account={account()} onChange={setAccount} />
              )}
            </Show>
          )}
        </Match>
      </Switch>
      <Show when={data()}>
        {(list) => (
          <ServiceCards
            connections={{
              twitch: list().twitch,
              github: list().github,
              battlenet: list().battlenet,
              spotify: list().spotify,
              xbox: list().xbox,
              playstation: list().playstation,
            }}
            onChange={(service, account) =>
              setData((current) =>
                current
                  ? {
                      ...current,
                      [service]: {
                        available: current[service]?.available ?? true,
                        account,
                      },
                    }
                  : current,
              )
            }
          />
        )}
      </Show>
      <Show when={data()}>
        {(list) => (
          <BlueskyCard
            connection={list().bluesky}
            onChange={(account) =>
              setData((current) =>
                current
                  ? {
                      ...current,
                      bluesky: {
                        available: current.bluesky?.available ?? true,
                        account,
                      },
                    }
                  : current,
              )
            }
          />
        )}
      </Show>
      {/* only where the server offers it, or while an account is linked */}
      <Show when={offeredDiscord()}>
        {(connection) => (
          <DiscordCard
            connection={connection()}
            onChange={(account) =>
              setData((current) =>
                current
                  ? {
                      ...current,
                      discord: {
                        available: current.discord?.available ?? true,
                        account,
                      },
                    }
                  : current,
              )
            }
          />
        )}
      </Show>
      <Small>
        <Trans>
          From Steam. Steam is a trademark of Valve Corporation; Zrzur is not
          affiliated with Valve. Game pictures, achievement names and icons
          belong to their owners.
        </Trans>
      </Small>
      <Small>
        <Trans>
          Twitch, GitHub and Battle.net are trademarks of their owners. Zrzur is
          not affiliated with them or endorsed by them.
        </Trans>
      </Small>
    </Column>
  );
}

/** What linking Steam copies */
function SteamWhatWeCopy() {
  return (
    <p>
      <strong>
        <Trans>We will copy:</Trans>
      </strong>{" "}
      <Trans>
        your Steam name and link, your game count, hours played, your 10 most
        played games with their achievement counts, and up to 60 of your latest
        achievements in those games with their name, description and the day you
        unlocked them (no time of day). We take this from what Steam shows
        publicly and keep it in the EU. Game pictures and achievement icons come
        from Steam and load through Zrzur's servers, so Steam does not see who
        views your profile.
      </Trans>
    </p>
  );
}

/** Steam's "Keep in mind": the tie, the days, the US transfer, Art. 9 */
function SteamKeepInMind() {
  return (
    <p>
      <strong>
        <Trans>Keep in mind:</Trans>
      </strong>{" "}
      <Trans>
        this ties your Steam account to your Zrzur account. The unlock days show
        when you played.
      </Trans>{" "}
      <UsTransfer name="Steam" /> <MayReveal />
    </p>
  );
}

/** How Steam's copy stays current */
function SteamUpdates() {
  return (
    <p>
      <strong>
        <Trans>Updates:</Trans>
      </strong>{" "}
      <Trans>
        we copy it again only when you press Refresh. Private on Steam means
        nothing shows here. You can hide or disconnect at any time in Settings;
        disconnecting deletes this copy.
      </Trans>
    </p>
  );
}

/** The Steam row before linking, and the consent step before leaving */
function SteamConnect(props: { available: boolean }) {
  const client = useClient();
  const [asking, setAsking] = createSignal(false);
  const [agreed, setAgreed] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [stuck, setStuck] = createSignal(false);

  async function go() {
    setBusy(true);
    setError(undefined);
    setStuck(false);
    try {
      const { url } = await connectionsApi.start(
        client(),
        window.location.origin,
      );
      leaveForSignIn(url, () => {
        setStuck(true);
        setBusy(false);
      });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <SettingsSection title={<Trans>Steam</Trans>}>
      <SettingsRow
        icon={<Icon name="game-controller" size={20} />}
        title={<Trans>Connect Steam</Trans>}
        description={
          <Show
            when={props.available}
            fallback={<Trans>Steam can't be linked on this server yet.</Trans>}
          >
            <Trans>Your Steam name, games and achievements.</Trans>
          </Show>
        }
        control={() => (
          <Show when={props.available && !asking()}>
            <Button size="sm" onPress={() => setAsking(true)}>
              <Trans>Connect Steam</Trans>
            </Button>
          </Show>
        )}
      />
      <Show when={asking()}>
        <Body>
          <Consent role="group" aria-labelledby="steam-consent-title">
            <ConsentTitle id="steam-consent-title">
              <Trans>Connect Steam</Trans>
            </ConsentTitle>
            <p>
              <Trans>
                You will sign in on Steam's own page. Zrzur never sees that
                password.
              </Trans>
            </p>
            <SteamWhatWeCopy />
            <p>
              <strong>
                <Trans>Who sees it:</Trans>
              </strong>{" "}
              <Trans>
                anyone who can open your Zrzur profile. If you are under 18, or
                we do not know your age, only your friends. You see a preview
                first and can hide any game; a hidden game and its achievements
                show nowhere.
              </Trans>
            </p>
            <SteamKeepInMind />
            <SteamUpdates />
            <Checkbox
              checked={agreed()}
              onChange={(event) => setAgreed(event.currentTarget.checked)}
            >
              <ConsentLabel name="Steam" />
            </Checkbox>
            <Show when={error()}>
              <ErrorLine role="alert">
                <Trans>Steam could not be opened.</Trans>{" "}
                <TranslatedError error={error()} />
              </ErrorLine>
            </Show>
            <Show when={stuck()}>
              <SignInStuck name="Steam" />
            </Show>
            <Actions>
              <Button
                variant="outlined"
                isDisabled={busy()}
                onPress={() => {
                  setAsking(false);
                  setAgreed(false);
                  setError(undefined);
                  setStuck(false);
                }}
              >
                <Trans>Not now</Trans>
              </Button>
              <Button isDisabled={!agreed() || busy()} onPress={go}>
                <Trans>Continue to Steam</Trans>
              </Button>
            </Actions>
          </Consent>
        </Body>
      </Show>
    </SettingsSection>
  );
}

/** A linked Steam account: preview, what shows, refresh and disconnect */
function SteamLinked(props: {
  account: LinkedAccount;
  onChange: (account?: LinkedAccount) => void;
}) {
  // the game list is long: open while it is a preview (the time to
  // choose), closed once it is on the profile
  // eslint-disable-next-line solid/reactivity
  const [gamesOpen, setGamesOpen] = createSignal(!props.account.shown);
  const { t, i18n } = useLingui();
  const client = useClient();
  const queries = useQueryClient();
  const { openModal } = useModals();
  const [busy, setBusy] = createSignal(false);
  const [agreeNew, setAgreeNew] = createSignal(false);
  const [keptOld, setKeptOld] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [now, setNow] = createSignal(Date.now());

  const timer = setInterval(() => setNow(Date.now()), 15_000);
  onCleanup(() => clearInterval(timer));

  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale).format(value);

  async function run(action: () => Promise<LinkedAccount | undefined>) {
    setBusy(true);
    setError(undefined);
    try {
      props.onChange(await action());
      // the profile card shows the change at once
      queries.invalidateQueries({ queryKey: ["profile", client().user!.id] });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const hidden = (appid: number) => props.account.hidden_titles.includes(appid);

  const toggleGame = (appid: number, show: boolean) =>
    run(() =>
      connectionsApi.edit(client(), {
        hidden_titles: show
          ? props.account.hidden_titles.filter((id) => id !== appid)
          : [...props.account.hidden_titles, appid],
      }),
    );

  const canRefresh = () => now() >= props.account.refresh_after;
  /** The service name, the same in every language */
  const name = () => "Steam";

  /** Refresh before agreeing to the text in use: show that text instead */
  const refresh = () => {
    if (props.account.consent_current) {
      return run(() => connectionsApi.refresh(client()));
    }
    setKeptOld(false);
    queueMicrotask(() =>
      document.getElementById("steam-reconsent-title")?.focus(),
    );
  };

  /** What others would see, with the pictures, before switching it on */
  const preview = () =>
    openModal({
      type: "steam_games",
      games: {
        service: props.account.service,
        display_name: props.account.display_name,
        profile_url: props.account.profile_url,
        private: props.account.private,
        game_count: props.account.game_count,
        total_hours: props.account.total_hours,
        games: props.account.games.filter((g) => !hidden(g.appid)),
        achievements: props.account.achievements.filter(
          (a) => !hidden(a.appid),
        ),
      },
    });

  return (
    <SettingsSection
      title={<Trans>Steam</Trans>}
      aside={
        <Status data-shown={props.account.shown}>
          <Show
            when={props.account.shown}
            fallback={<Trans>Not on your profile</Trans>}
          >
            <Trans>On your profile</Trans>
          </Show>
        </Status>
      }
    >
      <SettingsRow
        icon={<Icon name="game-controller" size={20} />}
        title={
          <Show
            when={props.account.display_name}
            fallback={<Trans>Steam account</Trans>}
          >
            <bdi>{props.account.display_name}</bdi>
          </Show>
        }
        description={
          <Show
            when={!props.account.private}
            fallback={
              <Trans>
                This Steam account or its game details are private. Make them
                public on Steam, then press Refresh.
              </Trans>
            }
          >
            {t`${number(props.account.game_count ?? 0)} games`}
            {" · "}
            {t`${number(props.account.total_hours ?? 0)} hours played`}
          </Show>
        }
        control={(ids) => (
          <Toggle
            checked={props.account.shown}
            disabled={busy()}
            aria-labelledby={ids.labelId}
            aria-label={t`Show on my profile`}
            onChange={(shown) =>
              run(() => connectionsApi.edit(client(), { shown }))
            }
          />
        )}
      />
      <Body>
        <Show when={!props.account.consent_current && !keptOld()}>
          <Consent role="group" aria-labelledby="steam-reconsent-title">
            <ConsentTitle id="steam-reconsent-title" tabIndex={-1}>
              {t`Updated consent for ${name()}`}
            </ConsentTitle>
            <p>
              <Trans>
                We have updated what you agree to when you link Steam: it now
                covers game pictures and up to 60 of your latest achievements
                with the day you unlocked them (no time of day), and it names
                where your data goes. Until you agree, Refresh stays off and
                nothing new shows.
              </Trans>
            </p>
            <SteamWhatWeCopy />
            <SteamKeepInMind />
            <SteamUpdates />
            <Checkbox
              checked={agreeNew()}
              onChange={(event) => setAgreeNew(event.currentTarget.checked)}
            >
              <ConsentLabel name="Steam" />
            </Checkbox>
            <Actions>
              <Button
                variant="outlined"
                size="sm"
                isDisabled={busy()}
                onPress={() => setKeptOld(true)}
              >
                <Trans>Keep it as it is</Trans>
              </Button>
              <Button
                variant="outlined"
                size="sm"
                isDisabled={busy() || !agreeNew()}
                onPress={() =>
                  run(() =>
                    connectionsApi.edit(client(), {
                      consent: STEAM_CONSENT_VERSION,
                    }),
                  )
                }
              >
                <Trans>Save</Trans>
              </Button>
            </Actions>
          </Consent>
        </Show>
        <Show when={!props.account.shown}>
          <Note>
            <Trans>
              A preview: nothing shows on your profile until you turn it on.
              Untick any game you want to keep to yourself.
            </Trans>
          </Note>
        </Show>
        <Show when={props.account.games.length}>
          <GamesToggle
            type="button"
            aria-expanded={gamesOpen()}
            onClick={() => setGamesOpen(!gamesOpen())}
          >
            <span>
              {t`Games on your profile: ${number(
                props.account.games.filter((g) => !hidden(g.appid)).length,
              )} of ${number(props.account.games.length)}`}
            </span>
            <Icon name={gamesOpen() ? "caret-up" : "caret-down"} size={16} />
          </GamesToggle>
        </Show>
        <Show when={props.account.games.length && gamesOpen()}>
          <Games aria-label={t`Most played games`}>
            <For each={props.account.games}>
              {(game) => (
                <li>
                  <Checkbox
                    checked={!hidden(game.appid)}
                    disabled={busy()}
                    onChange={(event) =>
                      toggleGame(game.appid, event.currentTarget.checked)
                    }
                  >
                    <GameRow>
                      <SteamTile
                        url={game.icon_url}
                        name={game.name}
                        size={28}
                      />
                      <GameLine>
                        <bdi lang="en">{game.name}</bdi>
                        <GameFacts>
                          {t`${number(game.hours)} h`}
                          <Show when={game.achievements_total}>
                            {" · "}
                            {t`${number(game.achievements_unlocked ?? 0)} of ${number(game.achievements_total ?? 0)} achievements`}
                          </Show>
                        </GameFacts>
                      </GameLine>
                    </GameRow>
                  </Checkbox>
                </li>
              )}
            </For>
          </Games>
        </Show>
        <Show when={error()}>
          <ErrorLine role="alert">
            <Trans>That did not work.</Trans>{" "}
            <TranslatedError error={error()} />
          </ErrorLine>
        </Show>
        <Footer>
          <Small>
            <Trans>
              Disconnecting deletes everything Zrzur copied from Steam at once.
            </Trans>
          </Small>
          <Actions>
            <Show when={!props.account.private}>
              <Button variant="outlined" size="sm" onPress={preview}>
                <Trans>Open preview</Trans>
              </Button>
            </Show>
            <Button
              variant="outlined"
              size="sm"
              isDisabled={busy() || !canRefresh()}
              onPress={refresh}
            >
              <Trans>Refresh</Trans>
            </Button>
            <Button
              variant="outlined"
              size="sm"
              isDisabled={busy()}
              onPress={() =>
                run(async () => {
                  await connectionsApi.disconnect(client());
                  return undefined;
                })
              }
            >
              <Trans>Disconnect</Trans>
            </Button>
          </Actions>
        </Footer>
      </Body>
    </SettingsSection>
  );
}

const Note = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

const Small = styled("p", {
  base: {
    margin: 0,
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-secondary)",
  },
});

const Failure = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-primary)",
    border: "var(--z-box-border)",
  },
});

const Consent = styled("div", {
  base: {
    background: "var(--z-box-bg)",
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    // phones: the fill and corner of every settings group, no frame
    // (owner, 2026-11-17: one box look everywhere)
    _phone: {
      border: "none",
      borderRadius: "var(--z-shape-card)",
      boxShadow: "none",
      background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
    },
    border: "var(--z-box-border)",
    color: "var(--z-fg-primary)",
    fontSize: "14px",
    lineHeight: "20px",

    "& p": { margin: 0 },
  },
});

const ConsentTitle = styled("h3", {
  base: {
    margin: 0,
    fontSize: "16px",
    lineHeight: "24px",
    fontWeight: 600,
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    justifyContent: "flex-end",
  },
});

const ErrorLine = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-danger)",
  },
});

const Status = styled("span", {
  base: {
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-secondary)",

    "&[data-shown=true]": {
      color: "var(--z-fg-primary)",
    },
  },
});

/**
 * Everything under the account row, in the card's own frame: 16 px from
 * the sides and bottom, an inset hairline above like the rows have
 */
const Body = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "16px",
    "&::before": {
      content: "''",
      position: "absolute",
      top: 0,
      insetInline: "16px",
      height: "1px",
      background: "var(--z-border-subtle)",
    },
  },
});

const Games = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "12px",
  },
});

/** The note about disconnecting and the two buttons, on one line when it fits */
const Footer = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    paddingTop: "16px",
    borderTop: "1px solid var(--z-border-subtle)",
    "& > p": { flex: "1 1 220px", minWidth: 0 },
  },
});

const GamesToggle = styled("button", {
  base: {
    all: "unset",
    // all: unset drops it; the tap area needs it (unsetTapArea.test.ts)
    position: "relative",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    padding: "10px 12px",
    borderRadius: "var(--z-radius)",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    _hover: { background: "var(--z-row-hover, rgba(255,255,255,0.03))" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
    },
  },
});

const GameRow = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,
  },
});

const GameLine = styled("span", {
  base: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-primary)",
  },
});

const GameFacts = styled("span", {
  base: {
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-secondary)",
  },
});
