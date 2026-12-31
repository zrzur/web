import { lazy } from "@revolt/common/lib/lazyPart";
import {
  For,
  JSX,
  Match,
  Show,
  Suspense,
  Switch,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { ServerMember, User, UserProfile } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { Button } from "../../design";
import { ProfileActivity } from "../activity/ProfileActivity";

import { ProfileBio } from "./ProfileBio";
import { ProfileCard, ProfileSkeleton } from "./ProfileCard";
import { connectionInterests } from "./ProfileConnections";
import { ProfileGamesPanel } from "./ProfileGames";
import { ProfileInterests } from "./ProfileInterests";
import { ProfileJoined } from "./ProfileJoined";
import { ProfileLinks } from "./ProfileLinks";
import { ProfileRoles } from "./ProfileRoles";
import type { FullProfile } from "./linkedGames";
import { profileGames } from "./linkedGames";
import { profileConnections } from "./linkedServices";
import { profileLocked } from "./privateProfile";
import {
  type ProfileSize,
  ProfileSizeContext,
  ProfileWidthContext,
} from "./profileSize";
import { showsJoined, visibleSections } from "./sections";
import { watchSize } from "./watchSize";

// a bot's About, maker and commands: loaded when a bot's card first opens
const ProfileBotAbout = lazy(() => import("./ProfileBotAbout"));
const ProfileOwner = lazy(() => import("./ProfileOwner"));
const ProfileCommands = lazy(() => import("./ProfileCommands"));

// lazy: app code is loaded after the UI layer
const CommunityCreations = lazy(
  () =>
    import("@revolt/app/interface/settings/user/profile/CommunityCreations"),
);
const ProfileWearing = lazy(
  () => import("@revolt/app/interface/settings/user/profile/ProfileWearing"),
);
// lazy: asks the server only when a profile opens, never on first load
const ProfileMutuals = lazy(() => import("./ProfileMutuals"));
// the teams they are in (proposal 0008): asked for when a profile opens
const ProfileTeams = lazy(() => import("./ProfileTeams"));
// lazy: app code; asks the server only when a profile opens
const ProfileTournaments = lazy(
  () => import("../../../../../src/interface/tournaments/ProfileTournaments"),
);

/**
 * Everything below the name, the same on the card and the full profile: the
 * one place profile content is drawn, so the two can never differ. The dialog
 * only gives it more width and adds Note and ID after it.
 */
export function ProfileBody(props: {
  user: User;
  member?: ServerMember;
  profile?: UserProfile;
  loading?: boolean;
  failed?: boolean;
  /** Loads the profile again after it failed */
  onRetry?: () => void;
  /** Open the long text and show more of what is listed */
  full?: boolean;
  bot?: { owner?: string };
  onClose?: () => void;
  /** More sections after these */
  children?: JSX.Element;
}) {
  // read by the sections below, each time they draw
  const size = (): ProfileSize => (props.full ? "full" : "card");
  // a private account (or a profile kept to fewer people): the server sent
  // nothing of it, and the card says so instead of showing empty parts
  const locked = () => profileLocked(props.user, props.profile);
  // the server keeps the profile to people who share a server or a chat
  const closed = () =>
    !props.user.self && !!(props.profile as FullProfile | undefined)?.closed;

  // how wide the content is: a framed profile on a phone is narrower, and
  // the tiles in a row follow it (profileSize.ts)
  const [width, setWidth] = createSignal<number>();
  let unwatch: (() => void) | undefined;
  onCleanup(() => unwatch?.());
  // with the page's layout: never read on its own, out of step
  const measure = (card: HTMLDivElement) => {
    unwatch?.();
    unwatch = watchSize(card, (size) => setWidth(size.width || undefined));
  };

  return (
    <ProfileSizeContext.Provider value={size}>
      <ProfileWidthContext.Provider value={width}>
        <Show when={!props.loading} fallback={<ProfileSkeleton />}>
          <ProfileCard ref={measure}>
            <Show when={props.failed}>
              <section>
                <LoadError>
                  <Trans>Couldn't load this profile.</Trans>
                </LoadError>
                <Show when={props.onRetry}>
                  <Retry>
                    <Button
                      size="sm"
                      shape="square"
                      variant="tonal"
                      onPress={() => props.onRetry!()}
                    >
                      <Icon name="arrow-clockwise" size={16} />
                      <Trans>Try again</Trans>
                    </Button>
                  </Retry>
                </Show>
              </section>
            </Show>
            <Show when={!locked() && closed()}>
              <section data-testid="profile-closed">
                <PrivateNotice>
                  <Icon name="lock-simple" size={20} />
                  <span>
                    <Trans>
                      Their profile shows to people who share a server or a chat
                      with them.
                    </Trans>
                  </span>
                </PrivateNotice>
              </section>
            </Show>
            <Show when={locked()}>
              <section>
                <PrivateNotice>
                  <Icon name="lock-simple" size={20} />
                  <span>
                    <strong>
                      <Trans>This account is private</Trans>
                    </strong>
                    <Trans>Only their friends see more.</Trans>
                  </span>
                </PrivateNotice>
              </section>
            </Show>
            <Show when={!locked() && !closed()}>
              {/* what they are doing right now, above everything else */}
              <ProfileActivity user={props.user} />
              <ProfileSections
                user={props.user}
                member={props.member}
                profile={props.profile}
                full={props.full}
                onClose={props.onClose}
              />
              <Show when={props.bot}>
                {/* own boundary: loading it never suspends the channel */}
                <Suspense>
                  <ProfileCommands
                    botId={props.user.id}
                    serverId={props.member?.id.server}
                  />
                </Suspense>
              </Show>
              <ProfileRoles member={props.member} full={props.full} />
              {/* no teams and no tournaments on a profile (owner, 2026-12-07:
                  a profile is the person; teams live on the team page and
                  tournaments on their server) */}
              <Show when={!props.user.self}>
                {/* each part that downloads on its own waits in its own place:
                  without a Suspense here the wait went up to the page, and
                  the Designs page went blank and came back (owner,
                  2026-11-29: "it refreshes by itself") */}
                <Suspense>
                  <ProfileMutuals
                    user={props.user}
                    full={props.full}
                    onClose={props.onClose}
                  />
                </Suspense>
              </Show>
              {/* the facts about the account go last (owner, 2026-11-29): what
                a bot is and who made it, then since when they are here */}
              <Show when={props.bot}>
                <Suspense fallback={<BotPlaceholder aria-hidden="true" />}>
                  <ProfileBotAbout
                    botId={props.user.id}
                    official={props.user.officialBot}
                    onClose={props.onClose}
                  />
                  <ProfileOwner botId={props.user.id} bot={props.bot!} />
                </Suspense>
              </Show>
              <Show when={showsJoined(props.profile?.sections)}>
                <ProfileJoined user={props.user} member={props.member} />
              </Show>
            </Show>
            {props.children}
          </ProfileCard>
        </Show>
      </ProfileWidthContext.Provider>
    </ProfileSizeContext.Provider>
  );
}

const PrivateNotice = styled("p", {
  base: {
    margin: 0,
    display: "flex",
    alignItems: "center",
    gap: "12px",
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    "& span": { display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { color: "var(--z-fg-primary)", fontWeight: 600 },
  },
});

const Retry = styled("div", {
  base: { display: "flex", marginBlockStart: "8px" },
});

const LoadError = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

/**
 * The sections a person chose, in their order. What is hidden never reaches
 * this code: the server leaves it out.
 */
export function ProfileSections(props: {
  user: User;
  member?: ServerMember;
  profile?: UserProfile;
  full?: boolean;
  /** Closes the card or dialog when a section leads somewhere else */
  onClose?: () => void;
}) {
  const { t } = useLingui();
  // every linked service that has something to show, in a fixed order;
  // a new service adds its entry here
  const interests = createMemo(() => {
    const games = profileGames(props.profile);
    return [
      ...(games
        ? [
            {
              id: "games",
              label: t`Games`,
              panel: () => <ProfileGamesPanel games={games} />,
            },
          ]
        : []),
      // Twitch, GitHub, Battle.net (section "connections"); the server
      // leaves out whatever section the person hid
      ...connectionInterests(profileConnections(props.profile)),
    ];
  });
  // Interests draw once, where the first of its two sections sits
  const interestsAt = createMemo(() =>
    visibleSections(props.profile?.sections).find(
      (id) => id === "games" || id === "connections",
    ),
  );

  return (
    <For each={visibleSections(props.profile?.sections)}>
      {(section) => (
        <Switch>
          {/* "member_since" is drawn last of all, by ProfileBody */}
          <Match when={section === "about"}>
            <ProfileBio content={props.profile?.content} full={props.full} />
          </Match>
          <Match when={section === "links"}>
            <ProfileLinks links={props.profile?.links} />
          </Match>
          <Match when={section === "creations" && props.profile?.creator}>
            <Suspense>
              <CommunityCreations
                userId={props.user.id}
                wearer={{
                  name: props.user.displayName ?? props.user.username,
                  avatar: props.user.animatedAvatarURL,
                }}
                banner={props.profile?.animatedBannerURL}
                onLeave={props.onClose}
              />
            </Suspense>
          </Match>
          <Match when={section === "wearing" && props.profile?.creator}>
            <Suspense>
              <ProfileWearing user={props.user} onLeave={props.onClose} />
            </Suspense>
          </Match>
          <Match when={section === interestsAt() && interests().length}>
            <ProfileInterests interests={interests()} />
          </Match>
        </Switch>
      )}
    </For>
  );
}

/** As tall as "About this bot" with two lines, while its code loads */
const BotPlaceholder = styled("div", {
  base: {
    minHeight: "96px",
  },
});
