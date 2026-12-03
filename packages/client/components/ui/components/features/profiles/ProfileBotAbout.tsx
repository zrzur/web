import { Show } from "solid-js";

import { Plural, Trans } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { Button } from "../../design";
import { ProfileSection } from "./ProfileCard";
import { botStanding } from "./botAbout";
import { useOfficialInvite } from "./officialInvite";
import { usePublicBot } from "./usePublicBot";

/** Only ordinary web addresses become links */
export const safeLink = (url?: string) =>
  url && /^https?:\/\//i.test(url) ? url : undefined;

/**
 * About a bot, from its public page: how many servers it is in, its privacy
 * policy and terms, its support server when it is verified, and a warning
 * when Zrzur has not verified it. Nothing is shown for a private bot the
 * reader cannot see.
 */
export default function ProfileBotAbout(props: {
  botId: string;
  official?: boolean;
  /** Closes the card or dialog when the support server's invite opens */
  onClose?: () => void;
}) {
  const bot = usePublicBot(() => props.botId);
  // a verified bot's official server: zrzur.cc/<code>, opened in the app
  const support = useOfficialInvite(
    () => props.botId,
    () => bot()?.verified,
  );
  const navigate = useNavigate();
  const openSupport = () => {
    const code = support();
    if (!code) return;
    // the invite dialog, as any zrzur.cc/<code> link opens it
    navigate(`/invite/${encodeURIComponent(code)}`);
    props.onClose?.();
  };

  const privacy = () => safeLink(bot()?.privacyPolicyUrl);
  const terms = () => safeLink(bot()?.termsOfServiceUrl);

  return (
    <Show
      when={bot()}
      fallback={
        // the space it will take, so what follows does not jump
        <Show when={bot.loading()}>
          <Waiting aria-hidden="true" />
        </Show>
      }
    >
      {(bot) => (
        <Show
          // nothing left to say (a verified bot with no count or links):
          // no empty heading
          when={
            botStanding(props.official, bot().verified) === "unverified" ||
            bot().serverCount !== undefined ||
            privacy() ||
            terms() ||
            support()
          }
        >
          <ProfileSection title={<Trans>About this bot</Trans>}>
            <Facts data-testid="bot-about">
              {/* verified and official bots carry their mark beside the name:
                only a bot without one says so here (owner, 2026-11-29) */}
              <Show
                when={
                  botStanding(props.official, bot().verified) === "unverified"
                }
              >
                <li data-verified="false" data-standing="unverified">
                  <Icon name="info" size={16} />
                  <Trans>Not verified by Zrzur</Trans>
                </li>
              </Show>
              <Show when={bot().serverCount !== undefined}>
                <li>
                  <Icon name="users-three" size={16} />
                  <Plural
                    value={bot().serverCount!}
                    _0="Not in any servers yet"
                    one="In # server"
                    other="In # servers"
                  />
                </li>
              </Show>
            </Facts>
            <Show when={privacy() || terms()}>
              <Links>
                <Show when={privacy()}>
                  <a href={privacy()} target="_blank" rel="noopener noreferrer">
                    <Trans>Privacy policy</Trans>
                  </a>
                </Show>
                <Show when={terms()}>
                  <a href={terms()} target="_blank" rel="noopener noreferrer">
                    <Trans>Terms of service</Trans>
                  </a>
                </Show>
              </Links>
            </Show>
            <Show when={support()}>
              <Support>
                <Button
                  size="sm"
                  variant="tonal"
                  onPress={openSupport}
                  data-testid="bot-support-server"
                >
                  <Icon name="headset" size={16} />
                  <Trans>Support server</Trans>
                </Button>
              </Support>
            </Show>
          </ProfileSection>
        </Show>
      )}
    </Show>
  );
}

const Facts = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "13px",
      lineHeight: "20px",
      color: "var(--profile-ink-2, var(--z-fg-secondary))",
    },
    "& li[data-verified='true']": {
      "--z-icon-color": "var(--z-status-success)",
      color: "var(--profile-ink, var(--z-fg-primary))",
    },
  },
});

const Links = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "4px 16px",
    fontSize: "13px",
    lineHeight: "20px",
    "& a": {
      color: "var(--z-link)",
      textDecoration: "none",
    },
    "& a:hover": { textDecoration: "underline" },
    "& a:focus-visible": {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "2px",
      borderRadius: "4px",
    },
  },
});

const Support = styled("div", {
  base: { display: "flex", marginBlockStart: "4px" },
});

/** As tall as About with two lines, while the bot's page loads */
const Waiting = styled("div", {
  base: { minHeight: "96px" },
});
