/* @refresh reload */
/**
 * The app: every page of the signed-in app, plus sign-in
 */
import { ActivityLinkPage } from "@revolt/activities";
import { lazy } from "@revolt/common/lib/lazyPart";

import { Route } from "@solidjs/router";
import { Component, Show } from "solid-js";
import { Dynamic } from "solid-js/web";

import { desktopReturnTarget } from "./interface/desktopReturnLink";
import { MountContext, loginRoutes, renderRoutes } from "./mount";
import {
  BotRedirect,
  GiftRedirect,
  InviteRedirect,
  PWARedirect,
  SettingsRedirect,
} from "./redirects";

// pages that are not part of chatting load on first visit
// The signed-in app loads after the first screen: someone on the login page
// only downloads the login code (the service worker keeps the app for later)
const Interface = lazy(() => import("./Interface"));
const HomePage = lazy(() =>
  import("./interface/Home").then((m) => ({ default: m.HomePage })),
);
const ServerHome = lazy(() =>
  import("./interface/ServerHome").then((m) => ({ default: m.ServerHome })),
);
const ChannelPage = lazy(() =>
  import("./interface/channels/ChannelPage").then((m) => ({
    default: m.ChannelPage,
  })),
);

// pages that are not the first screen load when opened
const BrowsePage = lazy(() =>
  import("./interface/browse/BrowsePage").then((m) => ({
    default: m.BrowsePage,
  })),
);
const VideoPage = lazy(() =>
  import("./interface/video/VideoPage").then((m) => ({ default: m.VideoPage })),
);
const Friends = lazy(() =>
  import("./interface/Friends").then((m) => ({ default: m.Friends })),
);
const You = lazy(() =>
  import("./interface/You").then((m) => ({ default: m.You })),
);
const TeamsHome = lazy(() =>
  import("@revolt/app/interface/teams/TeamsRoutes").then((m) => ({
    default: m.TeamsHome,
  })),
);
const TeamRoute = lazy(() =>
  import("@revolt/app/interface/teams/TeamsRoutes").then((m) => ({
    default: m.TeamRoute,
  })),
);
const MyEventsPage = lazy(() =>
  import("./interface/events/MyEventsPage").then((m) => ({
    default: m.MyEventsPage,
  })),
);
const EventsPage = lazy(() =>
  import("./interface/events/EventsPage").then((m) => ({
    default: m.EventsPage,
  })),
);
const ApplicationsPage = lazy(() =>
  import("./interface/applications/ApplicationsPage").then((m) => ({
    default: m.ApplicationsPage,
  })),
);
// leagues (proposal 0030): seasons and team rankings, their own chunk
const LeaguesRoute = lazy(() =>
  import("./interface/leagues/Leagues").then((m) => ({
    default: m.LeaguesRoute,
  })),
);
const TournamentsPage = lazy(() =>
  import("./interface/tournaments/TournamentsPage").then((m) => ({
    default: m.TournamentsPage,
  })),
);
const PublicTournamentPage = lazy(() =>
  import("./interface/tournaments/PublicTournament").then((m) => ({
    default: m.PublicTournamentPage,
  })),
);
const EventLinkPage = lazy(() =>
  import("./interface/events/EventLinkPage").then((m) => ({
    default: m.EventLinkPage,
  })),
);
const EventInvitationPage = lazy(() =>
  import("./interface/events/EventLinkPage").then((m) => ({
    default: m.EventInvitationPage,
  })),
);
const LobbyPage = lazy(() =>
  import("./interface/lobby/Lobby").then((m) => ({ default: m.LobbyPage })),
);
const Designs = lazy(() =>
  import("./interface/Designs").then((m) => ({ default: m.Designs })),
);
const Developers = lazy(() =>
  import("./interface/Developers").then((m) => ({ default: m.Developers })),
);
// the admin panel: its own chunk, fetched only by the Zrzur Team
const Admin = lazy(() =>
  import("./interface/admin/Admin").then((m) => ({ default: m.Admin })),
);
// the developer docs: their own chunk, shown without the chat client
const DevelopersDocs = lazy(() =>
  import("./interface/DevelopersDocs").then((m) => ({
    default: m.DevelopersDocs,
  })),
);
const DevelopmentPage = lazy(() =>
  import("./interface/Development").then((m) => ({
    default: m.DevelopmentPage,
  })),
);
const Discover = lazy(() =>
  import("./interface/Discover").then((m) => ({ default: m.Discover })),
);
const DesktopReturn = lazy(() =>
  import("./interface/DesktopReturn").then((m) => ({
    default: m.DesktopReturn,
  })),
);
const SteamReturn = lazy(() =>
  import("./interface/SteamReturn").then((m) => ({ default: m.SteamReturn })),
);
const ServiceReturn = lazy(() =>
  import("./interface/ServiceReturn").then((m) => ({
    default: m.ServiceReturn,
  })),
);
const DiscordMovePage = lazy(() =>
  import("./interface/discordMove/DiscordMovePage").then((m) => ({
    default: m.DiscordMovePage,
  })),
);
// the page behind an invite link: open to everyone, its own small chunk
const InvitePage = lazy(() => import("@revolt/auth/src/invite/InvitePage"));
// every badge and how it is earned: open to everyone, its own small chunk
const BadgeGuide = lazy(() => import("./interface/badgeGuide/BadgeGuide"));
// Zrzur Voice asks to be signed in with this account: its own small chunk
const VoiceSignIn = lazy(() =>
  import("./interface/VoiceSignIn").then((m) => ({ default: m.VoiceSignIn })),
);
const OAuthPages = lazy(() =>
  import("./interface/OAuth").then((m) => ({ default: m.OAuthPages })),
);

/**
 * A connection's return page: handed on to the desktop app when the app
 * started the sign-in (no sign-in needed here), else finished in the web
 * app as before
 */
function ConnectionReturn(props: { page: Component }) {
  const target = desktopReturnTarget(
    window.location.pathname,
    window.location.search,
  );
  return (
    <Show
      when={target}
      fallback={
        <Interface>
          <Dynamic component={props.page} />
        </Interface>
      }
    >
      {(link) => <DesktopReturn target={link()} />}
    </Show>
  );
}

const appRoutes = () => (
  <Route component={MountContext}>
    {loginRoutes()}
    {/* an invite link shows the server before any form, signed in or not */}
    <Route path="/invite/:code" component={InvitePage} />
    {/* the public badge guide, signed in or not */}
    <Route path="/badges" component={BadgeGuide} />
    {/* an event's share link opens for people who are not signed in too */}
    <Route path="/e/:path" component={EventLinkPage} />
    {/* a public tournament's bracket, read-only, signed in or not */}
    <Route path="/t/:id" component={PublicTournamentPage} />
    {/* a service sends people back here after they signed in there; a
        sign-in the desktop app started goes on to the app, signed in or not */}
    <Route
      path="/connections/steam/return"
      component={() => <ConnectionReturn page={SteamReturn} />}
    />
    <Route
      path="/connections/:service/return"
      component={() => <ConnectionReturn page={ServiceReturn} />}
    />
    {/* the docs never wait for the gateway, signed in or not */}
    <Route path="/developers/docs/*" component={DevelopersDocs} />
    <Route path="/" component={Interface}>
      <Route path="/e/join/:code" component={EventInvitationPage} />
      <Route path="/pwa" component={PWARedirect} />
      <Route path="/dev" component={DevelopmentPage} />
      <Route path="/discover/*" component={Discover} />
      <Route path="/developers/*" component={Developers} />
      <Route path="/admin/*" component={Admin} />
      <Route path="/oauth2/*" component={OAuthPages} />
      <Route path="/voice-sign-in" component={VoiceSignIn} />
      <Route path="/discord-move/*" component={DiscordMovePage} />
      <Route path="/designs/*" component={Designs} />
      <Route path="/settings" component={SettingsRedirect} />
      <Route path="/settings/:page" component={SettingsRedirect} />
      <Route path="/invite-dialog/:code" component={InviteRedirect} />
      <Route path="/bot/:code" component={BotRedirect} />
      <Route path="/gift/:code" component={GiftRedirect} />
      <Route path="/activities/:app" component={ActivityLinkPage} />
      {/* the short form, for a server whose short-link origin is the app itself */}
      <Route path="/b/:code" component={BotRedirect} />
      <Route path="/video/:site?/:id?" component={VideoPage} />
      <Route path="/browse/:page?" component={BrowsePage} />
      <Route path="/friends" component={Friends} />
      <Route path="/events" component={MyEventsPage} />
      <Route path="/teams/:page?" component={TeamsHome} />
      <Route path="/team/:team/:tab?" component={TeamRoute} />
      <Route path="/leagues/:season?" component={LeaguesRoute} />
      <Route path="/you" component={You} />
      <Route path="/server/:server/*">
        <Route path="/channel/:channel/*" component={ChannelPage} />
        <Route path="/lobby" component={LobbyPage} />
        <Route path="/events/:event?" component={EventsPage} />
        <Route
          path="/applications/:application?"
          component={ApplicationsPage}
        />
        <Route path="/tournaments/:a?/:b?/:c?" component={TournamentsPage} />
        <Route path="/*" component={ServerHome} />
      </Route>
      <Route path="/channel/:channel/*" component={ChannelPage} />
      <Route path="/*" component={HomePage} />
    </Route>
  </Route>
);

renderRoutes(appRoutes);
