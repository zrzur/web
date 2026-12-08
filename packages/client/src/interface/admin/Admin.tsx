import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createResource,
  createSignal,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import { useLocation, useNavigate } from "@revolt/routing";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  type AdminApi,
  type PanelAccess,
  accessApi,
  adminApi,
  clock,
  errorType,
  sessionEnded,
  timeLeft,
} from "./adminApi";
import { AnnouncementsSection } from "./announcementsView";
import { BadgesSection } from "./badgesView";
import { BillingSection } from "./billingView";
import { BotsSection } from "./botsView";
import { BugsSection } from "./bugsView";
import { DataSection } from "./dataView";
import { DiscoverSection } from "./discoverView";
import { EmailsSection } from "./emailsView";
import { type UploadTag, Stack } from "./kit";
import { AuditSection } from "./manageViews";
import { OfficialSection } from "./officialView";
import { OverviewSection, ServicesSection } from "./overviewView";
import { Actions, Card, PersonBadge, SignIn } from "./parts";
import { PluginsSection } from "./pluginsView";
import { RanksSection } from "./ranksView";
import { ReportsSection } from "./reportsView";
import { DesignsSection } from "./reviewViews";
import { SearchSection } from "./searchView";
import { useSectionName } from "./sectionNames";
import {
  type SectionGroup,
  type SectionId,
  GROUP_ORDER,
  visibleSections,
} from "./sections";
import { SettingsSection } from "./sectionViews";
import { ServersSection } from "./serversView";
import { TeamsSection } from "./teamsView";
import { TicketsSection } from "./ticketsView";
import { UsersSection } from "./usersView";
import { WaitingFor, useWaiting, waitingIn } from "./waitingView";

/** A staff session lasts ten minutes at most */
const SESSION_MS = 10 * 60 * 1000;

/** A staff session, in memory only */
type Session = { api: AdminApi; expiresAt: number };

/**
 * The admin panel (`/admin/<section>`): the one place the Zrzur Team runs
 * the platform from. Shown only to people the server lets in; every
 * section and every change is checked again by the server.
 */
export function Admin() {
  const client = useClient();
  const instance = useInstance();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLingui();

  const goBack = () =>
    window.history.length > 1 ? navigate(-1) : navigate("/app");

  const [access, { refetch: retryAccess }] = createResource(() =>
    accessApi(client()).access(),
  );

  // someone without a staff rank who types /admin is taken back to the app,
  // as if there were no such page: nothing of the panel shows to them
  // (owner, 2026-12-06). The server refuses every panel request anyway.
  createEffect(() => {
    const a = access.loading ? undefined : access();
    if (a && !a.staff) navigate("/app", { replace: true });
  });
  const [session, setSession] = createSignal<Session>();
  const [busy, setBusy] = createSignal(false);
  const [signInError, setSignInError] = createSignal<string>();
  const [ended, setEnded] = createSignal(false);

  // the clock: the session ends on the server after ten minutes, and here
  // at the same moment
  const [now, setNow] = createSignal(Date.now());
  const tick = setInterval(() => {
    setNow(Date.now());
    const open = session();
    if (open && timeLeft(open.expiresAt, Date.now()) === 0) endSession();
  }, 1000);
  onCleanup(() => clearInterval(tick));

  function endSession() {
    setSession(undefined);
    setEnded(true);
  }

  // leaving the panel signs the staff session out
  onCleanup(() => {
    const open = session();
    if (open) open.api.close().catch(() => undefined);
  });
  // so does closing or reloading the tab
  const leave = () => {
    const open = session();
    if (open) open.api.closeOnLeave();
  };
  window.addEventListener("pagehide", leave);
  onCleanup(() => window.removeEventListener("pagehide", leave));

  const [me] = createResource(session, (open) =>
    open.api.me().catch((error) => {
      if (sessionEnded(error)) endSession();
      throw error;
    }),
  );

  async function signIn(code: string) {
    setBusy(true);
    setSignInError(undefined);
    try {
      const opened = await accessApi(client()).open(code);
      setSession({
        api: adminApi(client(), opened.token),
        // counted on this device's clock (its time may differ from the
        // server's): ten minutes at most, whatever the server says
        expiresAt:
          Date.now() +
          Math.min(opened.idle_timeout_ms || SESSION_MS, SESSION_MS),
      });
      setEnded(false);
    } catch (error) {
      const type = errorType(error);
      setSignInError(
        type === "LockedOut"
          ? t`Too many wrong codes. Wait 15 minutes, then try again.`
          : type === "MissingPlatformPermission"
            ? t`The admin panel is not open to your rank yet.`
            : type === "InvalidSession"
              ? t`The server does not accept panel sign-ins from this address. Add it to staff_origins in the server settings.`
              : type === "NotPrivileged"
                ? t`Your account has no staff rank.`
                : t`That code did not work. Wait for the next code and try again.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const open = session();
    setSession(undefined);
    if (open) await open.api.close().catch(() => undefined);
  }

  const sections = () => {
    const a = access();
    return visibleSections(
      me()?.permissions ?? [],
      !!a && (a.owner || a.founder),
    );
  };
  const current = (): SectionId | "search" => {
    const id = location.pathname.split("/")[2] as SectionId | undefined;
    if ((id as string) === "search") return "search";
    return sections().find((s) => s.id === id)?.id ?? "overview";
  };

  /** The menu: the sections someone sees, under their headings */
  const groups = () =>
    GROUP_ORDER.map((group) => ({
      label: groupName(group),
      sections: sections().filter((s) => s.group === group),
    })).filter((g) => g.sections.length);

  const groupName = (group: SectionGroup) =>
    ({
      work: t`Daily work`,
      reviews: t`Reviews`,
      platform: t`Platform`,
      talk: t`Messages to people`,
      run: t`Running Zrzur`,
    })[group];

  // a computer only: phones and narrow windows get a note instead
  const device = useDevice();
  const narrowQuery = window.matchMedia("(max-width: 899px)");
  const [narrow, setNarrow] = createSignal(narrowQuery.matches);
  const onNarrow = () => setNarrow(narrowQuery.matches);
  narrowQuery.addEventListener("change", onNarrow);
  onCleanup(() => narrowQuery.removeEventListener("change", onNarrow));
  const narrowScreen = () => device.layout() === "phone" || narrow();

  /** What every section gets */
  const common = (api: AdminApi) => ({
    api,
    onEnded: endSession,
    permissions: me()?.permissions ?? [],
    owner: !!access() && (access()!.owner || access()!.founder),
    path: path(),
    go,
    files: files(),
    // the staff member's own upload, as in the app's settings
    upload: (tag: UploadTag, file: File) =>
      client().uploadFile(tag, file, instance.mediaUrl),
  });

  const sectionName = useSectionName();

  const files = () => client().configuration?.features.autumn?.url;
  const path = () => location.pathname.split("/").slice(3).filter(Boolean);
  const go = (to: string) => navigate(`/admin/${to}`);

  // what waits, counted once for the menu and the overview
  // (getters: the permissions arrive after the session opens)
  const waitingProps = {
    get api() {
      return session()!.api;
    },
    onEnded: endSession,
    get permissions() {
      return me()?.permissions ?? [];
    },
  };

  return (
    <Base>
      <Switch>
        <Match when={narrowScreen()}>
          <Centre>
            <Card data-testid="admin-computer-only">
              <Icon name="desktop" size={28} />
              <p>
                <Trans>
                  The admin panel opens on a computer only: in a browser or the
                  desktop app.
                </Trans>
              </p>
              <Actions>
                <button type="button" onClick={goBack}>
                  <Trans>Back</Trans>
                </button>
              </Actions>
            </Card>
          </Centre>
        </Match>
        {/* nothing shows until the rank is known: the panel is not shown to
            those it is not for, not even its loading line */}
        <Match when={access.loading}>
          <Centre />
        </Match>
        <Match when={access.error || !access()}>
          <Centre>
            <Card>
              <p>
                <Trans>The admin panel could not be reached. Try again.</Trans>
              </p>
              <Actions>
                <button type="button" data-primary onClick={retryAccess}>
                  <Trans>Try again</Trans>
                </button>
              </Actions>
            </Card>
          </Centre>
        </Match>
        <Match when={!access()!.staff}>
          <Centre />
        </Match>
        <Match when={!access()!.totp}>
          <Closed reason="no-totp" />
        </Match>
        <Match when={!access()!.admitted}>
          <Closed reason="gate" />
        </Match>
        <Match when={!session()}>
          <Centre>
            <Show when={ended()}>
              <Card>
                <p>
                  <Trans>
                    Your session ended after ten minutes. Sign in again to go
                    on.
                  </Trans>
                </p>
              </Card>
            </Show>
            <SignIn
              busy={busy()}
              error={signInError()}
              onSubmit={(code) => void signIn(code)}
            />
            <BackToApp type="button" onClick={goBack}>
              <Trans>Back to Zrzur</Trans>
            </BackToApp>
          </Centre>
        </Match>
        <Match when={session()}>
          {(open) => {
            const counts = useWaiting(waitingProps);
            return (
              <Layout>
                <Menu aria-label={t`Admin sections`}>
                  <Brand>
                    <Icon name="shield-check" size={20} />
                    <strong>
                      <Trans>Admin panel</Trans>
                    </strong>
                  </Brand>
                  <Show when={access()}>
                    {(a) => (
                      <PersonBadge
                        owner={a().owner}
                        founder={a().founder}
                        ranks={a().ranks}
                      />
                    )}
                  </Show>
                  <GlobalSearch
                    onSubmit={(event) => {
                      event.preventDefault();
                      const input = event.currentTarget.elements.namedItem(
                        "q",
                      ) as HTMLInputElement;
                      const text = input.value.trim();
                      if (text) go(`search/${encodeURIComponent(text)}`);
                    }}
                  >
                    <Icon name="magnifying-glass" size={16} />
                    <input
                      name="q"
                      type="search"
                      maxLength={100}
                      data-testid="admin-global-search"
                      placeholder={t`Search people, servers, bots, tickets`}
                    />
                  </GlobalSearch>
                  <For each={groups()}>
                    {(group) => (
                      <div class="group">
                        <h3>{group.label}</h3>
                        <For each={group.sections}>
                          {(section) => (
                            <a
                              href={`/admin/${section.id}`}
                              data-active={
                                current() === section.id ? "" : undefined
                              }
                              onClick={(event) => {
                                event.preventDefault();
                                navigate(`/admin/${section.id}`);
                              }}
                            >
                              <Icon name={section.icon} size={18} />
                              <span class="label">
                                {sectionName(section.id)}
                              </span>
                              <Show when={waitingIn(counts.latest, section.id)}>
                                {(n) => (
                                  <b
                                    data-testid={`admin-menu-count-${section.id}`}
                                  >
                                    {n() > 99 ? "99+" : n()}
                                  </b>
                                )}
                              </Show>
                            </a>
                          )}
                        </For>
                      </div>
                    )}
                  </For>
                  <Foot>
                    <Clock
                      data-testid="admin-clock"
                      data-low={
                        timeLeft(open().expiresAt, now()) < 60_000
                          ? ""
                          : undefined
                      }
                      title={t`Time left in this session`}
                    >
                      <Icon name="clock" size={16} />
                      {clock(timeLeft(open().expiresAt, now()))}
                    </Clock>
                    <button type="button" onClick={() => void signOut()}>
                      <Icon name="sign-out" size={16} />
                      <Trans>Sign out</Trans>
                    </button>
                    <button type="button" onClick={goBack}>
                      <Icon name="arrow-u-up-left" size={16} />
                      <Trans>Back to Zrzur</Trans>
                    </button>
                  </Foot>
                </Menu>
                <Main>
                  <Show when={!path().length && current() !== "search"}>
                    <h1>{sectionName(current() as SectionId)}</h1>
                  </Show>
                  <Switch>
                    <Match when={current() === "search"}>
                      <SearchSection
                        {...common(open().api)}
                        query={decodeURIComponent(path()[0] ?? "")}
                      />
                    </Match>
                    <Match when={current() === "overview"}>
                      <Stack>
                        <WaitingFor counts={counts} />
                        <OverviewSection {...common(open().api)} />
                      </Stack>
                    </Match>
                    <Match when={current() === "tickets"}>
                      <TicketsSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "bugs"}>
                      <BugsSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "users"}>
                      <UsersSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "servers"}>
                      <ServersSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "teams"}>
                      <TeamsSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "plugins"}>
                      <PluginsSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "bots"}>
                      <BotsSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "reports"}>
                      <ReportsSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "discover"}>
                      <DiscoverSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "designs"}>
                      <DesignsSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "badges"}>
                      <BadgesSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "announcements"}>
                      <AnnouncementsSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "official"}>
                      <OfficialSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "emails"}>
                      <EmailsSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "billing"}>
                      <BillingSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "services"}>
                      <ServicesSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "audit"}>
                      <AuditSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "team"}>
                      <RanksSection
                        {...common(open().api)}
                        access={access() as PanelAccess}
                      />
                    </Match>
                    <Match when={current() === "data"}>
                      <DataSection {...common(open().api)} />
                    </Match>
                    <Match when={current() === "settings"}>
                      <SettingsSection {...common(open().api)} />
                    </Match>
                  </Switch>
                </Main>
              </Layout>
            );
          }}
        </Match>
      </Switch>
    </Base>
  );
}

/** Why someone can't use the panel, in plain words */
function Closed(props: { reason: "no-totp" | "gate" }) {
  const { openModal } = useModals();
  return (
    <Centre>
      <Card data-testid={`admin-closed-${props.reason}`}>
        <Icon name="lock-simple" size={28} />
        <Switch>
          <Match when={props.reason === "no-totp"}>
            <p>
              <Trans>
                Turn on two-factor authentication (an authenticator app) in your
                account settings first. Without it the admin panel does not
                open.
              </Trans>
            </p>
            {/* straight to the page where it is turned on */}
            <Actions>
              <button
                type="button"
                data-primary
                onClick={() =>
                  openModal({
                    type: "settings",
                    config: "user",
                    context: { page: "account" },
                  })
                }
              >
                <Trans>Open settings</Trans>
              </button>
            </Actions>
          </Match>
          <Match when={props.reason === "gate"}>
            <p>
              <Trans>
                The admin panel is not open to your rank yet. The founder opens
                it rank by rank.
              </Trans>
            </p>
          </Match>
        </Switch>
      </Card>
    </Centre>
  );
}

const Base = styled("main", {
  base: {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    minWidth: 0,
    minHeight: 0,
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-base, var(--z-bg))",
    // One line weight for every icon in the panel, a little firmer than
    // the app's thin outline so small icons stay readable.
    "& .z-icon--outline": { "--z-icon-stroke": "1.75" },
  },
});

const Brand = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "4px 8px",
    fontSize: "16px",
    "--z-icon-color": "#E8B931",
    "& strong": { fontWeight: 700 },
  },
});

const Clock = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontVariantNumeric: "tabular-nums",
    fontWeight: 700,
    padding: "8px 10px",
    "&[data-low]": { color: "var(--z-status-warning)" },
  },
});

const Centre = styled("div", {
  base: {
    flex: 1,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "14px",
    padding: "48px 16px",
    "& > section": { width: "100%", maxWidth: "460px" },
  },
});

const BackToApp = styled("button", {
  base: {
    border: "none",
    background: "transparent",
    color: "var(--z-fg-muted)",
    cursor: "pointer",
    fontSize: "13px",
    _hover: { color: "var(--z-fg-primary)", textDecoration: "underline" },
  },
});

const Layout = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
  },
});

const Menu = styled("nav", {
  base: {
    width: "264px",
    flexShrink: 0,
    overflowY: "auto",
    padding: "16px 12px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    borderInlineEnd: "1px solid var(--z-border-subtle)",
    background: "var(--z-card-bg)",
    "& > span": { alignSelf: "flex-start", marginInlineStart: "8px" },
    "& .group": { display: "flex", flexDirection: "column", gap: "1px" },
    "& h3": {
      margin: "8px 0 4px",
      paddingInline: "12px",
      fontSize: "11px",
      fontWeight: 700,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--z-fg-muted)",
    },
    "& a": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "8px 12px",
      borderRadius: "9px",
      color: "var(--z-fg-secondary)",
      textDecoration: "none",
      whiteSpace: "nowrap",
      fontWeight: 500,
      fontSize: "14px",
      _hover: { background: "var(--z-hover)", color: "var(--z-fg-primary)" },
      // A long name (German, Arabic) wraps to a second line instead of
      // being cut to "Rep…".
      "& .label": {
        flex: 1,
        minWidth: 0,
        whiteSpace: "normal",
        lineHeight: 1.3,
        overflowWrap: "anywhere",
      },
      "& b": {
        minWidth: "20px",
        paddingInline: "6px",
        height: "20px",
        borderRadius: "999px",
        display: "inline-grid",
        placeItems: "center",
        fontSize: "11px",
        fontWeight: 700,
        background: "var(--z-status-warning)",
        color: "#1A1205",
      },
    },
    "& a[data-active]": {
      background: "var(--z-btn-surface-hover)",
      color: "var(--z-fg-primary)",
      fontWeight: 700,
      borderInlineStart: "3px solid #E8B931",
      paddingInlineStart: "9px",
    },
  },
});

const GlobalSearch = styled("form", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "0 10px",
    borderRadius: "10px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-muted)",
    _focusWithin: { borderColor: "var(--z-focus)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      padding: "9px 0",
      border: "none",
      outline: "none",
      background: "transparent",
      color: "var(--z-fg-primary)",
      fontSize: "13px",
    },
  },
});

const Foot = styled("div", {
  base: {
    marginTop: "auto",
    paddingTop: "10px",
    borderTop: "1px solid var(--z-border-subtle)",
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& button": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "8px 10px",
      borderRadius: "9px",
      border: "none",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      cursor: "pointer",
      fontSize: "14px",
      textAlign: "start",
      _hover: { background: "var(--z-hover)", color: "var(--z-fg-primary)" },
    },
  },
});

const Main = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    overflowY: "auto",
    // what people type runs in its own direction: an English line in the
    // Arabic panel starts on the left, an Arabic one on the right
    "& textarea, & input:not([type]), & input[type=text], & input[type=search]":
      {
        unicodeBidi: "plaintext",
        textAlign: "start",
      },
    padding: "24px 32px 48px",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    "& > *": { flexShrink: 0 },
    "& > h1": { fontSize: "22px", fontWeight: 700, margin: 0 },
  },
});
