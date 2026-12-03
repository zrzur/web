import {
  For,
  Match,
  Show,
  Switch,
  createResource,
  createSignal,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useLocation, useNavigate } from "@revolt/routing";
import { Header } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { HeaderIcon } from "../common/CommonHeader";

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
import { BadgesSection } from "./badgesView";
import { BotsSection } from "./botsView";
import { Stack } from "./kit";
import {
  AnnouncementsSection,
  AuditSection,
  BillingSection,
} from "./manageViews";
import { Card, PersonBadge, SignIn } from "./parts";
import { ReportsSection } from "./reportsView";
import { DesignsSection, DiscoverSection } from "./reviewViews";
import { type SectionId, visibleSections } from "./sections";
import { GateSection, OverviewSection, TeamSection } from "./sectionViews";
import { ServersSection } from "./serversView";
import { TicketsSection } from "./ticketsView";
import { UsersSection } from "./usersView";
import { WaitingFor } from "./waitingView";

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
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLingui();

  const goBack = () =>
    window.history.length > 1 ? navigate(-1) : navigate("/app");

  const [access] = createResource(() => accessApi(client()).access());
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
          Date.now() + Math.min(opened.idle_timeout_ms || SESSION_MS, SESSION_MS),
      });
      setEnded(false);
    } catch (error) {
      const type = errorType(error);
      setSignInError(
        type === "LockedOut"
          ? t`Too many wrong codes. Wait 15 minutes, then try again.`
          : type === "MissingPlatformPermission"
            ? t`The admin panel is not open to your rank yet.`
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
  const current = (): SectionId => {
    const id = location.pathname.split("/")[2] as SectionId | undefined;
    return sections().find((s) => s.id === id)?.id ?? "overview";
  };

  /** What every section gets */
  const common = (api: AdminApi) => ({
    api,
    onEnded: endSession,
    permissions: me()?.permissions ?? [],
    owner: !!access() && (access()!.owner || access()!.founder),
  });

  const sectionName = (id: SectionId) =>
    ({
      overview: t`Overview`,
      tickets: t`Tickets and support`,
      users: t`Users`,
      servers: t`Servers`,
      bots: t`Bots`,
      reports: t`Reports and safety`,
      discover: t`Discover`,
      designs: t`Designs`,
      badges: t`Badges and programs`,
      announcements: t`Announcements`,
      billing: t`Billing`,
      audit: t`Audit log`,
      team: t`Team and ranks`,
      settings: t`Settings`,
    })[id];

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon onBack={goBack}>
          <Icon name="shield-check" size={22} />
        </HeaderIcon>
        <Title>
          <Trans>Admin panel</Trans>
        </Title>
        <Show when={access()}>
          {(a) => (
            <PersonBadge
              owner={a().owner}
              founder={a().founder}
              ranks={a().ranks}
            />
          )}
        </Show>
        <Show when={session()}>
          {(open) => (
            <Clock
              data-testid="admin-clock"
              data-low={
                timeLeft(open().expiresAt, now()) < 60_000 ? "" : undefined
              }
            >
              <Icon name="timer" size={16} />
              {clock(timeLeft(open().expiresAt, now()))}
              <button type="button" onClick={() => void signOut()}>
                <Trans>Sign out</Trans>
              </button>
            </Clock>
          )}
        </Show>
      </Header>
      <Switch>
        <Match when={access.loading}>
          <Centre>
            <Trans>Loading…</Trans>
          </Centre>
        </Match>
        <Match when={access.error || !access()}>
          <Centre>
            <Card>
              <p>
                <Trans>The admin panel could not be reached. Try again.</Trans>
              </p>
            </Card>
          </Centre>
        </Match>
        <Match when={!access()!.staff}>
          <Closed reason="not-staff" />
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
          </Centre>
        </Match>
        <Match when={session()}>
          {(open) => (
            <Layout>
              <Menu aria-label={t`Admin sections`}>
                <For each={sections()}>
                  {(section) => (
                    <a
                      href={`/admin/${section.id}`}
                      data-active={current() === section.id ? "" : undefined}
                      onClick={(event) => {
                        event.preventDefault();
                        navigate(`/admin/${section.id}`);
                      }}
                    >
                      <Icon name={section.icon} size={18} />
                      <span>{sectionName(section.id)}</span>
                    </a>
                  )}
                </For>
              </Menu>
              <Main>
                <h1>{sectionName(current())}</h1>
                <Switch>
                  <Match when={current() === "overview"}>
                    <Stack>
                      <WaitingFor {...common(open().api)} />
                      <OverviewSection {...common(open().api)} />
                    </Stack>
                  </Match>
                  <Match when={current() === "tickets"}>
                    <TicketsSection {...common(open().api)} />
                  </Match>
                  <Match when={current() === "users"}>
                    <UsersSection {...common(open().api)} />
                  </Match>
                  <Match when={current() === "servers"}>
                    <ServersSection {...common(open().api)} />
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
                  <Match when={current() === "billing"}>
                    <BillingSection {...common(open().api)} />
                  </Match>
                  <Match when={current() === "audit"}>
                    <AuditSection {...common(open().api)} />
                  </Match>
                  <Match when={current() === "team"}>
                    <TeamSection
                      api={open().api}
                      access={access() as PanelAccess}
                      onEnded={endSession}
                    />
                  </Match>
                  <Match when={current() === "settings"}>
                    <GateSection api={open().api} onEnded={endSession} />
                  </Match>
                </Switch>
              </Main>
            </Layout>
          )}
        </Match>
      </Switch>
    </Base>
  );
}

/** Why someone can't use the panel, in plain words */
function Closed(props: { reason: "not-staff" | "no-totp" | "gate" }) {
  return (
    <Centre>
      <Card data-testid={`admin-closed-${props.reason}`}>
        <Icon name="lock-simple" size={28} />
        <Switch>
          <Match when={props.reason === "not-staff"}>
            <p>
              <Trans>The admin panel is for the Zrzur Team only.</Trans>
            </p>
          </Match>
          <Match when={props.reason === "no-totp"}>
            <p>
              <Trans>
                Turn on two-factor authentication (an authenticator app) in your
                account settings first. Without it the admin panel does not
                open.
              </Trans>
            </p>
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
  },
});

const Title = styled("span", {
  base: { fontSize: "16px", fontWeight: 600, marginInlineEnd: "8px" },
});

const Clock = styled("span", {
  base: {
    marginInlineStart: "auto",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontVariantNumeric: "tabular-nums",
    fontWeight: 600,
    "&[data-low]": { color: "var(--z-status-warning)" },
    "& button": {
      marginInlineStart: "8px",
      padding: "4px 10px",
      borderRadius: "8px",
      border: "1px solid var(--z-border-subtle)",
      background: "transparent",
      color: "inherit",
      cursor: "pointer",
    },
  },
});

const Centre = styled("div", {
  base: {
    flex: 1,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "12px",
    padding: "40px 16px",
    "& > section": { width: "100%", maxWidth: "460px" },
  },
});

const Layout = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    mdDown: { flexDirection: "column" },
  },
});

const Menu = styled("nav", {
  base: {
    width: "240px",
    flexShrink: 0,
    overflowY: "auto",
    padding: "12px",
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    borderInlineEnd: "1px solid var(--z-border-subtle)",
    mdDown: {
      width: "100%",
      flexDirection: "row",
      overflowX: "auto",
      borderInlineEnd: "none",
      borderBottom: "1px solid var(--z-border-subtle)",
    },
    "& a": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "9px 12px",
      borderRadius: "10px",
      color: "var(--z-fg-secondary)",
      textDecoration: "none",
      whiteSpace: "nowrap",
      fontWeight: 500,
      _hover: { background: "var(--z-hover)", color: "var(--z-fg-primary)" },
    },
    "& a[data-active]": {
      background: "var(--z-btn-surface-hover)",
      color: "var(--z-fg-primary)",
      fontWeight: 700,
    },
  },
});

const Main = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    overflowY: "auto",
    padding: "20px 24px",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    "& > *": { flexShrink: 0 },
    "& > h1": { fontSize: "20px", fontWeight: 700, margin: 0 },
    mdDown: { padding: "16px" },
  },
});
