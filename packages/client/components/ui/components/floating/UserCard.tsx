import { useQuery } from "@tanstack/solid-query";
import { JSX, onMount, Show } from "solid-js";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { loaded } from "@revolt/common/lib/loaded";
import { insertMention, isMentionClick } from "@revolt/keybinds/mention";
import { useModals } from "@revolt/modal";

import {
  themeColours,
  userStyleOf,
} from "@revolt/ui/components/features/profiles/userStyle";

import { Profile } from "../features";
import { ProfileEffect } from "../features/profiles/effects/ProfileEffect";
import { FramedCard } from "../features/profiles/frames/ProfileFrame";
import { fetchFullProfile } from "../features/profiles/linkedGames";
import { mutualFor } from "../features/profiles/mutualCache";
import { profileLocked } from "../features/profiles/privateProfile";
import { createProfileTheme } from "../features/profiles/profileTheme";
import { PROFILE_FRESH_MS } from "../features/profiles/warmProfile";

/**
 * Profile popout shown next to a name or avatar
 *
 * [banner .......... ⋯ ✕]
 *  (avatar) (status)   [+]
 *  Name            badges
 *  username#0000 • pronouns
 *  their sections, in their order
 *  roles, in common
 *  -------------------------------
 *  [ Message @name            ➤ ]
 *  [ View full profile          ]
 *
 * Everything scrolls inside the card, the foot included: it is the card's
 * last part. Your own card has Edit profile where the message box is for
 * others.
 */
export function UserCard(
  props: JSX.Directives["floating"]["userCard"] &
    object & { onClose: () => void },
) {
  const { isMobile } = useDevice();
  const { openModal } = useModals();
  const client = useClient();
  const query = useQuery(() => ({
    queryKey: ["profile", props.user.id],
    queryFn: () => fetchFullProfile(client(), props.user),
    // a card warmed by the pointer a moment ago is not loaded again
    staleTime: PROFILE_FRESH_MS,
  }));
  // Read through `loaded`, never the query's data directly: a pending read
  // suspends, and the whole card stayed blank until the profile arrived.
  // Name, picture and roles are known already; the rest fills in.
  const profile = () => loaded(query);
  // what both people share starts with the profile, not after it
  if (!props.user.self) void mutualFor(props.user, client().user?.id ?? "");

  // the second click of a double-click on a name lands on the card that the
  // first click just opened: it must not jump on to the full profile
  const openedAt = Date.now();

  function openFull(now?: unknown) {
    // `now` is true only for the phone path; click handlers pass an event
    if (now !== true && Date.now() - openedAt < 450) return;
    openModal({ type: "user_profile", user: props.user, member: props.member });
    props.onClose();
  }

  onMount(() => {
    if (isMobile) openFull(true);
  });

  /** Shift+click mentions the person in the message box (Ctrl+/) */
  function clickBanner(event: MouseEvent) {
    if (isMentionClick(event) && insertMention("user", props.user.id)) {
      props.onClose();
      return;
    }
    openFull(event);
  }

  // a private profile seen from outside: plain, without the person's looks
  const locked = () => profileLocked(props.user, profile());

  // the person's chosen colours, or their banner's, colour the whole card
  const theme = createProfileTheme(
    () => (locked() ? undefined : profile()?.bannerURL),
    () => props.user.id,
    () => (locked() ? undefined : themeColours(userStyleOf(props.user))),
  );

  const style = () => (locked() ? undefined : userStyleOf(props.user));

  return (
    <Show when={!isMobile}>
      <FramedCard
        fit
        frame={style()?.profile_frame}
        file={style()?.profile_frame_file}
      >
        <Card role="dialog" aria-label={props.user.displayName} style={theme()}>
          <ProfileEffect effect={style()?.effect} file={style()?.effect_file} />

          {/* the directive takes the class (see HomeSidebarPhone): beside a
            class attribute its own classes were lost and a long profile
            could not be scrolled to its end */}
          <div use:invisibleScrollable={{ class: scroller() }}>
            <Profile.Banner
              size="card"
              user={props.user}
              member={props.member}
              locked={locked()}
              bannerUrl={profile()?.animatedBannerURL}
              onClick={clickBanner}
              onClickAvatar={clickBanner}
              corner={
                <Profile.CornerActions
                  user={props.user}
                  member={props.member}
                  onClose={props.onClose}
                />
              }
              edge={
                <Profile.AddFriend
                  user={props.user}
                  member={props.member}
                  onClose={props.onClose}
                />
              }
            />

            <Body>
              <Profile.Identity
                user={props.user}
                member={props.member}
                size="card"
                locked={locked()}
              />
              {/* a bot's main action: under the name */}
              <Show when={props.user.bot && !props.user.self}>
                <Profile.Actions
                  user={props.user}
                  member={props.member}
                  onClose={props.onClose}
                  compact
                />
              </Show>

              <Profile.Body
                user={props.user}
                member={props.member}
                profile={profile()}
                loading={query.isLoading}
                failed={query.isError}
                bot={props.bot}
                onClose={props.onClose}
              />
            </Body>

            {/* the last thing in the card: it scrolls with the rest */}
            <Profile.Footer
              user={props.user}
              member={props.member}
              onClose={props.onClose}
              onOpenFull={() => openFull(true)}
            />
          </div>
        </Card>
      </FramedCard>
    </Show>
  );
}

const Card = styled("div", {
  base: {
    "--profile-surface": "var(--z-bg-popover, var(--z-bg-raised))",
    // glass inside a profile only (owner, 2026-12-06): every box in the
    // profile is a see-through layer of the card's own colour, blurred
    "--profile-chip": "rgb(255 255 255 / 0.06)",
    "--profile-chip-hover": "rgb(255 255 255 / 0.1)",
    "--profile-panel": "rgb(255 255 255 / 0.05)",
    "--profile-glass-blur": "blur(14px) saturate(140%)",
    "--profile-glass-edge":
      "inset 0 0 0 1px rgb(255 255 255 / 0.09), inset 0 1px 0 rgb(255 255 255 / 0.07)",

    position: "relative",
    display: "flex",
    flexDirection: "column",
    width: "360px",
    maxWidth: "calc(100vw - 24px)",
    // the card and its frame fit the window with 12 px to spare (the frame's
    // room is set by FramedCard; without a frame 4 px each, 16 px in all)
    maxHeight:
      "min(640px, calc(100dvh - var(--z-frame-top, 4px) - var(--z-frame-bottom, 4px) - 24px))",
    overflow: "hidden",

    color: "var(--profile-ink, var(--z-fg-primary))",
    background: "var(--z-float-sheen, none), var(--z-popover-bg)",
    border: "1px solid var(--z-popover-border)",
    borderRadius: "14px",
    boxShadow: "var(--z-popover-lift)",

    // a phone shows it as a sheet: edge to edge, on the sheet's own edge
    _phone: {
      minWidth: "100vw",
      marginInline: "-8px",
      marginBlockEnd: "calc(-12px - var(--z-safe-bottom))",
      maxHeight: "calc(78dvh - 23px)",
      // framed, the card floats over the bottom edge with its frame whole
      // round it (FloatingManager's sheet): what is left of the screen
      "[data-framed] > &": {
        maxHeight:
          "min(calc(78dvh - 23px), calc(100dvh - var(--z-frame-top) - var(--z-frame-bottom) - 24px - var(--z-safe-top, 0px) - var(--z-safe-bottom, 0px)))",
      },
      paddingBlockEnd: "var(--z-safe-bottom)",
      border: "none",
      borderRadius: "14px 14px 0 0",
      boxShadow: "none",
    },
  },
});

const scroller = cva({
  base: {
    flex: "1 1 auto",
    minHeight: 0,
    overflowY: "auto",
    overflowX: "hidden",
    overscrollBehavior: "contain",
  },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "4px 16px 16px",
  },
});
