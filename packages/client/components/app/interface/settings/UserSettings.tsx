import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { Server } from "@zrzur/sdk/solid";
import { css } from "styled-system/css";

import { useClient, useClientLifecycle } from "@revolt/client";
import { richPresenceEnabled } from "@revolt/client/ActivityWorker";
import { billingAvailable } from "@revolt/client/billing";
import { hasGrantsOnly } from "@revolt/client/billingShown";
import { CONFIGURATION, useDevice } from "@revolt/common";
import {
  SOURCE_CODE_URL,
  THIRD_PARTY_NOTICES_URL,
  serverBuildOf,
  shortCommit,
} from "@revolt/common/lib/buildInfo";
import { STAFF_TOOLS_ENABLED } from "@revolt/common/lib/staffTools";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import { fetchLatestChangelog } from "@revolt/modal/modals/changelogFeed";
import { pluginsEnabled } from "@revolt/plugins/enabled";
import { useNavigate } from "@revolt/routing";
import { ColouredText, Column, Text, iconSize } from "@revolt/ui";
import { ReleaseBadge } from "@revolt/ui/components/design/ReleaseBadge";
import { BadgeMark } from "@revolt/ui/components/features/profiles/badges/BadgeMark";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  campaign as MdCampaign,
  keyboard as MdKeybinds,
  logout as MdLogout,
  mic as MdMic,
  notifications as MdNotifications,
  palette as MdPalette,
  rate_review as MdRateReview,
  science as MdScience,
  shield as MdShield,
} from "@revolt/ui/icons/legacy";

import pkg from "../../../../../../package.json";

import { SettingsConfiguration } from ".";
import { StickerList } from "./server/stickers/StickerList";
import { SettingsTabs } from "./SettingsTabs";
import { AccountCard, BackCard } from "./user/_AccountCard";
import { AccessibilitySettings } from "./user/Accessibility";
import { MyAccount } from "./user/Account";
import { ActivitySettings } from "./user/activity/ActivitySettings";
import { adminEntryShown } from "./user/adminEntry";
import AdvancedSettings from "./user/Advanced";
import { AppearanceMenu } from "./user/appearance";
import { ScreenLayoutSettings } from "./user/appearance/ScreenLayoutSettings";
import { BugReportForm } from "./user/badges/BugReportDialog";
import { MyBadges } from "./user/badges/MyBadges";
import { BlockedUsers } from "./user/BlockedUsers";
import { ConnectedApps } from "./user/ConnectedApps";
import { Connections } from "./user/connections/Connections";
import { EncryptionSettings } from "./user/Encryption";
import { Feedback } from "./user/Feedback";
import { IgnoredUsers } from "./user/IgnoredUsers";
import { KeybindsSettings } from "./user/Keybinds";
import { LanguageSettings } from "./user/Language";
import { MyData } from "./user/myData/MyData";
import Native from "./user/Native";
import Notifications from "./user/notifications/Notifications";
import { PluginsPage } from "./user/plugins";
import { PrivacySettings } from "./user/Privacy";
import { EditProfile, ServerProfiles } from "./user/profile";
import {
  ReportsAndStanding,
  SafetyReviewPage,
  safetyAccess,
} from "./user/safety";
import { SaveDataSettings } from "./user/SaveData";
import { Sessions } from "./user/Sessions";
import { StreamerModeSection } from "./user/StreamerMode";
import { PlusPage, Subscriptions } from "./user/subscriptions";
import {
  ContactSupport,
  NewTicketPage,
  TicketPage,
  TicketTitle,
} from "./user/support/ContactSupport";
import { VoiceSettings } from "./user/voice/VoiceSettings";
import { whatsNewUrl } from "./whatsNew";

const Config: SettingsConfiguration<{ server: Server }> = {
  /**
   * Page titles
   * @param key
   */
  title(ctx, key) {
    // reached from Advanced, not listed in the sidebar
    if (key === "plugins") return (<Trans>Plugins</Trans>) as unknown as string;
    // a page under Feedback & reports: its name in the path above it
    if (key === "feedback/report")
      return (<Trans>Report a bug</Trans>) as unknown as string;
    // pages under Contact support: a new ticket, or one ticket by its id
    if (key === "support/new")
      return (<Trans>Write to support</Trans>) as unknown as string;
    if (key === "support/new/feature")
      return (<Trans>Suggest a feature</Trans>) as unknown as string;
    if (key.startsWith("support/"))
      return (<TicketTitle id={key.slice(8)} />) as unknown as string;

    return ctx.entries
      .flatMap((category) => category.entries)
      .find((entry) => entry.id === key)?.title as string;
  },

  /**
   * Render the current client settings page
   */
  // we take care of the reactivity ourselves
  /* eslint-disable solid/reactivity */
  /* eslint-disable solid/components-return-once */
  render(props) {
    const id = props.page();
    const { t } = useLingui();

    switch (id) {
      case "account":
      case "sessions":
      case "encryption":
        return (
          <SettingsTabs
            label={t`My account`}
            initial={id}
            tabs={[
              {
                id: "account",
                label: <Trans>Account</Trans>,
                render: () => <MyAccount />,
              },
              {
                // the devices signed in to this account (sessions)
                id: "sessions",
                label: <Trans>Devices</Trans>,
                render: () => <Sessions />,
              },
              {
                // end-to-end encryption of direct messages and groups (0023)
                id: "encryption",
                label: <Trans>Encryption</Trans>,
                render: () => <EncryptionSettings />,
              },
            ]}
          />
        );
      case "appearance":
        return <AppearanceMenu />;
      case "streaming":
        return <StreamerModeSection />;
      case "screen-layout":
        return <ScreenLayoutSettings />;
      case "accessibility":
        return <AccessibilitySettings />;
      case "advanced":
        return <AdvancedSettings />;
      case "plugins":
        // a saved or typed path to this page leads to Advanced while plugins are off
        return pluginsEnabled(useClient()()) ? (
          <PluginsPage />
        ) : (
          <AdvancedSettings />
        );
      case "profile":
      case "server-profiles":
      case "badges":
      case "stickers":
        return (
          <SettingsTabs
            label={t`Profile`}
            initial={id}
            tabs={[
              {
                id: "profile",
                // the page is "Profile" already: the tab says what it holds
                label: <Trans>Edit profile</Trans>,
                render: () => <EditProfile />,
              },
              {
                // a nickname or avatar for one server
                id: "server-profiles",
                label: <Trans>Server profiles</Trans>,
                render: () => <ServerProfiles />,
              },
              {
                id: "badges",
                label: <Trans>Badges</Trans>,
                render: () => <MyBadges />,
              },
              {
                // stickers of your own, sent in any chat (owner, 2026-12-12)
                id: "stickers",
                label: <Trans>My stickers</Trans>,
                render: () => <StickerList own />,
              },
            ]}
          />
        );
      case "privacy":
      case "ignored":
      case "blocked":
      case "my-data":
        // who reaches you and who sees you, the people you keep out
        // (ignored, blocked) and your data: never on the profile
        return (
          <SettingsTabs
            label={t`Privacy & safety`}
            initial={id}
            tabs={[
              {
                id: "privacy",
                label: <Trans>Privacy</Trans>,
                render: () => <PrivacySettings />,
              },
              {
                id: "ignored",
                label: <Trans>Ignored</Trans>,
                render: () => <IgnoredUsers />,
              },
              {
                id: "blocked",
                label: <Trans>Blocked</Trans>,
                render: () => <BlockedUsers />,
              },
              {
                id: "my-data",
                label: <Trans>My data</Trans>,
                render: () => <MyData />,
              },
            ]}
          />
        );
      case "connections":
      case "activity":
      case "connected-apps":
        // what you link to Zrzur: other accounts, what you are doing, apps
        return (
          <SettingsTabs
            label={t`Connections`}
            initial={
              id === "activity" && !richPresenceEnabled(useClient()())
                ? "connections"
                : id
            }
            tabs={[
              {
                id: "connections",
                label: <Trans>Accounts</Trans>,
                render: () => <Connections />,
              },
              // hidden while the server has rich presence off
              ...(richPresenceEnabled(useClient()())
                ? [
                    {
                      id: "activity" as const,
                      label: <Trans>Activity</Trans>,
                      render: () => <ActivitySettings />,
                    },
                  ]
                : []),
              {
                id: "connected-apps",
                label: <Trans>Connected apps</Trans>,
                render: () => <ConnectedApps />,
              },
            ]}
          />
        );
      case "language":
        return <LanguageSettings />;
      case "feedback":
      case "reports":
        return (
          <SettingsTabs
            label={t`Feedback & reports`}
            initial={id}
            tabs={[
              {
                id: "feedback",
                label: <Trans>Feedback</Trans>,
                render: () => <Feedback />,
              },
              {
                id: "reports",
                label: <Trans>Reports & standing</Trans>,
                render: () => <ReportsAndStanding />,
              },
            ]}
          />
        );
      case "feedback/report":
        return <BugReportForm beta={[]} />;
      case "safety":
        // an old link to the page shows nothing while staff tools are hidden
        return STAFF_TOOLS_ENABLED ? <SafetyReviewPage /> : null;
      case "support":
        return <ContactSupport />;
      case "support/new":
        return <NewTicketPage />;
      case "support/new/feature":
        return <NewTicketPage category="feature" />;
      case "plus":
      case "subscriptions":
        // store off: only what Zrzur gave you, nothing to buy
        if (hasGrantsOnly()) return <Subscriptions />;
        return billingAvailable() ? (
          <SettingsTabs
            label={t`Zrzur Feather`}
            initial={id}
            tabs={[
              {
                id: "plus",
                label: <Trans>Feather</Trans>,
                render: () => <PlusPage />,
              },
              {
                id: "subscriptions",
                label: <Trans>Your subscriptions</Trans>,
                render: () => <Subscriptions />,
              },
            ]}
          />
        ) : null;
      case "native":
        return <Native />;
      case "voice":
        return <VoiceSettings />;
      case "keybinds":
        return <KeybindsSettings />;
      case "notifications":
        return <Notifications isDesktop={!!window.native} />;
      case "data":
        return <SaveDataSettings />;
      default:
        // one support ticket: support/<its id>
        if (id?.startsWith("support/")) return <TicketPage id={id.slice(8)} />;
        return null;
    }
  },
  /* eslint-enable solid/reactivity */
  /* eslint-enable solid/components-return-once */

  /**
   * Generate list of categories / entries for client settings
   * @returns List
   */
  list(_, onClose) {
    const { pop, openModal } = useModals();
    const navigate = useNavigate();
    const { logout } = useClientLifecycle();
    const client = useClient();
    // the server reports the commit it was built from (additive field)
    const serverBuild = () => serverBuildOf(client()?.configuration);
    const { limits, config } = useInstance();

    return {
      context: null!,
      prepend: (
        <Column gap="s">
          <BackCard onClose={onClose} />
          <AccountCard />
          <div />
        </Column>
      ),
      append: (
        <Column gap="none">
          <Text class="label">
            <span class={css({ userSelect: "none", fontWeight: "bold" })}>
              <Trans>App version:</Trans>
            </span>{" "}
            <bdi
              dir="ltr"
              class={css({ userSelect: "all", unicodeBidi: "isolate" })}
            >
              <span data-testid="web-version">{pkg.version}</span>
              <Show when={shortCommit()}> ({shortCommit()})</Show>
            </bdi>{" "}
            <ReleaseBadge channel={CONFIGURATION.RELEASE_CHANNEL} />
          </Text>
          <Show when={serverBuild()}>
            {(build) => (
              <Text class="label">
                <span class={css({ userSelect: "none", fontWeight: "bold" })}>
                  <Trans>Server version:</Trans>
                </span>{" "}
                <a
                  href={build().sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="server-source-link"
                >
                  <bdi dir="ltr" class={css({ unicodeBidi: "isolate" })}>
                    {build().version}
                    <Show when={build().commit}>
                      {" "}
                      ({build().commit.slice(0, 7)})
                    </Show>
                  </bdi>
                </a>
              </Text>
            )}
          </Show>
          <Show when={window.native}>
            <Text class="label">
              <Trans>Zrzur for Desktop</Trans>{" "}
              <bdi dir="ltr">{window.native.versions.desktop()}</bdi>
            </Text>
            <Text class="label">
              <span
                class={css({
                  fontSize: "0.8em",
                  lineHeight: "0.8em",
                  opacity: "0.5",
                })}
              >
                {/* the Tauri app has no Node: leave out what is empty */}
                {[
                  window.native.versions.electron(),
                  window.native.versions.node(),
                  window.native.versions.chrome(),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </Text>
          </Show>
          {/* the legal pages, the source code (AGPL) and the notices: small
              links under the list, not settings pages */}
          <Text class="label">
            <span
              class={css({
                display: "flex",
                flexWrap: "wrap",
                gap: "0.5em",
                opacity: "0.5",
                "& a": {
                  color: "inherit",
                  textDecoration: "none",
                  "&:hover": { textDecoration: "underline" },
                },
              })}
            >
              <Show when={config.features.legal_links}>
                {(links) => (
                  <>
                    <Show when={links().terms_of_service}>
                      <a
                        href={links().terms_of_service}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Trans>Terms</Trans>
                      </a>
                    </Show>
                    <Show when={links().privacy_policy}>
                      <a
                        href={links().privacy_policy}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Trans>Privacy</Trans>
                      </a>
                    </Show>
                    <Show when={links().guidelines}>
                      <a
                        href={links().guidelines}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Trans>Guidelines</Trans>
                      </a>
                    </Show>
                  </>
                )}
              </Show>
              <a
                href={SOURCE_CODE_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="source-code-link"
              >
                <Trans>Source code</Trans>
              </a>
              <a
                href={THIRD_PARTY_NOTICES_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Trans>Third-party notices</Trans>
              </a>
            </span>
          </Text>
        </Column>
      ),
      entries: [
        {
          // what is yours: the account, how others see you, who reaches
          // you, what you link (Discord's order)
          title: <Trans>User settings</Trans>,
          entries: [
            {
              id: "account",
              pages: ["sessions", "encryption"],
              // the account and the profile had two look-alike people
              icon: <Icon name="user-gear" size={20} />,
              title: <Trans>My account</Trans>,
            },
            {
              id: "profile",
              pages: ["server-profiles", "badges", "stickers"],
              icon: <Icon name="user-edit" size={20} />,
              title: <Trans>Profile</Trans>,
            },
            {
              // privacy, ignored and blocked people, your data
              id: "privacy",
              pages: ["ignored", "blocked", "my-data"],
              icon: <Icon name="lock-simple" size={20} />,
              title: <Trans>Privacy & safety</Trans>,
            },
            {
              // other accounts (Steam), activity, apps you let in
              id: "connections",
              pages: ["activity", "connected-apps"],
              icon: <Icon name="link" size={20} />,
              title: <Trans>Connections</Trans>,
            },
            // tabs of the pages above: page titles for links to them
            ...(
              [
                ["sessions", <Trans>My account</Trans>],
                ["encryption", <Trans>My account</Trans>],
                ["server-profiles", <Trans>Profile</Trans>],
                ["badges", <Trans>Profile</Trans>],
                ["stickers", <Trans>Profile</Trans>],
                ["ignored", <Trans>Privacy & safety</Trans>],
                ["blocked", <Trans>Privacy & safety</Trans>],
                ["my-data", <Trans>Privacy & safety</Trans>],
                ["activity", <Trans>Connections</Trans>],
                ["connected-apps", <Trans>Connections</Trans>],
              ] as const
            ).map(([id, title]) => ({
              id,
              icon: <></>,
              title,
              hidden: true,
            })),
          ],
        },
        {
          title: <Trans>Billing</Trans>,
          // only when the server offers Feather (test mode included), or
          // when Zrzur gave you something while the store is off
          hidden: !billingAvailable() && !hasGrantsOnly(),
          entries: [
            {
              id: "plus",
              pages: ["subscriptions"],
              hidden: !billingAvailable() && !hasGrantsOnly(),
              icon: <BadgeMark id="plus" />,
              title: <Trans>Zrzur Feather</Trans>,
            },
            {
              // a tab of Zrzur Feather
              id: "subscriptions",
              icon: <></>,
              title: <Trans>Zrzur Feather</Trans>,
              hidden: true,
            },
          ],
        },
        // The app's own settings, in three small groups instead of one long
        // list (owner, 2026-12-06): how it looks and speaks, calls and
        // notifications, and this device.
        {
          title: <Trans>Look & language</Trans>,
          entries: [
            {
              id: "appearance",
              icon: <MdPalette {...iconSize(20)} />,
              title: <Trans>Appearance</Trans>,
            },
            {
              id: "accessibility",
              icon: <Icon name="person-arms-spread" size={20} />,
              title: <Trans>Accessibility</Trans>,
            },
            {
              id: "language",
              icon: <Icon name="translate" size={20} />,
              title: <Trans>Language</Trans>,
            },
          ],
        },
        {
          title: <Trans>Calls & notifications</Trans>,
          entries: [
            {
              id: "voice",
              icon: <MdMic {...iconSize(20)} />,
              title: limits().video ? (
                <Trans>Voice & Video</Trans>
              ) : (
                <Trans>Voice</Trans>
              ),
            },
            {
              id: "notifications",
              icon: <MdNotifications {...iconSize(20)} />,
              title: <Trans>Notifications</Trans>,
            },
          ],
        },
        {
          // what is set for this computer or phone only
          title: <Trans>This device</Trans>,
          entries: [
            {
              id: "keybinds",
              // a phone has no keyboard to press them on: the page would
              // list things that cannot be done there
              hidden: window.matchMedia?.(
                "(max-width: 600px) and (pointer: coarse)",
              ).matches,
              icon: <MdKeybinds {...iconSize(20)} />,
              title: <Trans>Keyboard shortcuts</Trans>,
            },
            {
              id: "data",
              icon: <Icon name="cloud-arrow-down" size={20} />,
              title: <Trans>Save data</Trans>,
            },
            {
              id: "native",
              hidden: !window.native,
              icon: <Symbol size={20}>desktop_windows</Symbol>,
              title: <Trans>Desktop</Trans>,
            },
            {
              // what a stream must not show
              id: "streaming",
              icon: <Icon name="eye-slash" size={20} />,
              title: <Trans>Streamer mode</Trans>,
            },
            {
              // the window in parts, for a tall screen (0038)
              id: "screen-layout",
              icon: <Icon name="device-mobile" size={20} />,
              title: <Trans>Screen layout</Trans>,
            },
            {
              id: "advanced",
              icon: <MdScience {...iconSize(20)} />,
              title: <Trans>Advanced</Trans>,
            },
          ],
        },
        {
          title: <Trans>Help</Trans>,
          entries: [
            {
              id: "support",
              icon: <Symbol size={20}>headset_mic</Symbol>,
              title: <Trans>Contact support</Trans>,
            },
            {
              id: "feedback",
              pages: ["reports"],
              icon: <MdRateReview {...iconSize(20)} />,
              title: <Trans>Feedback & reports</Trans>,
            },
            {
              // a tab of Feedback & reports
              id: "reports",
              icon: <></>,
              title: <Trans>Feedback & reports</Trans>,
              hidden: true,
            },
            {
              // the changelog service is not running yet, so this did
              // nothing at all: open the blog, where we tell what is new,
              // in the app's language (owner, 2026-11-13)
              onClick: async () => {
                const changelog = await fetchLatestChangelog();
                if (changelog)
                  return openModal({ type: "changelog", changelog });
                window.open(
                  whatsNewUrl(document.documentElement.lang),
                  "_blank",
                  "noopener",
                );
              },
              icon: <MdCampaign {...iconSize(20)} />,
              title: <Trans>What's New</Trans>,
            },
            {
              id: "safety",
              icon: <MdShield {...iconSize(20)} />,
              title: <Trans>Trust & Safety</Trans>,
              // reviewers only (the API checks every request); hidden with
              // the other staff tools for now
              hidden:
                !STAFF_TOOLS_ENABLED || !safetyAccess(useClient()())?.review,
            },
          ],
        },
        {
          title: <Trans>Developers</Trans>,
          entries: [
            {
              // bots are managed in one place: the Developer Portal
              // a line icon like the rest (the filled logo stood out)
              icon: <Icon name="code" size={20} />,
              title: <Trans>Developer Portal</Trans>,
              onClick() {
                pop();
                navigate("/developers");
              },
            },
            {
              // the Zrzur Team's admin panel: shown only to those the
              // panel gate lets in (the server checks everything again),
              // on a computer only: the panel does not open on a phone
              icon: <Icon name="shield-check" size={20} />,
              title: <Trans>Admin panel</Trans>,
              hidden:
                useDevice().layout() === "phone" ||
                !adminEntryShown(useClient()()),
              onClick() {
                pop();
                navigate("/admin");
              },
            },
          ],
        },
        {
          entries: [
            {
              id: "logout",
              icon: (
                // red like its text (fill did nothing on a line icon)
                <span style={{ "--z-icon-color": "var(--z-icon-danger)" }}>
                  <MdLogout {...iconSize(20)} />
                </span>
              ),
              title: (
                <ColouredText colour="var(--md-sys-color-error)">
                  <Trans>Log out</Trans>
                </ColouredText>
              ),
              onClick() {
                pop();
                logout();
              },
            },
          ],
        },
      ],
    };
  },
};

export default Config;
