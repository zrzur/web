import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { loaded } from "@revolt/common/lib/loaded";
import { Dialog, DialogProps, Profile } from "@revolt/ui";
import { ProfileEffect } from "@revolt/ui/components/features/profiles/effects/ProfileEffect";
import { FramedCard } from "@revolt/ui/components/features/profiles/frames/ProfileFrame";
import { fetchFullProfile } from "@revolt/ui/components/features/profiles/linkedGames";
import { profileLocked } from "@revolt/ui/components/features/profiles/privateProfile";
import { ProfileId } from "@revolt/ui/components/features/profiles/ProfileId";
import { createProfileTheme } from "@revolt/ui/components/features/profiles/profileTheme";
import { withDefaultAvatar } from "@revolt/ui/components/features/profiles/sampleAvatars";
import {
  themeColours,
  userStyleOf,
} from "@revolt/ui/components/features/profiles/userStyle";
import { PROFILE_FRESH_MS } from "@revolt/ui/components/features/profiles/warmProfile";
import { Icon } from "@revolt/ui/icons/Icon";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Full profile: the card's sections with room to breathe, then Note and ID.
 *
 * [ banner                              x ]
 * [ (avatar) (status)  [Message] [+] [⋯] ]
 * [ Name                          badges ]
 * [ sections, roles in the server        ]
 * [ in common, Note, User ID             ]
 */
export function UserProfileModal(
  props: DialogProps & Modals & { type: "user_profile" },
) {
  const { t } = useLingui();
  const { openModal } = useModals();
  const client = useClient();

  const query = useQuery(() => ({
    queryKey: ["profile", props.user.id],
    queryFn: () => fetchFullProfile(client(), props.user),
    // the card just loaded it: not again
    staleTime: PROFILE_FRESH_MS,
  }));
  // read through `loaded`: a pending read suspends the whole dialog
  const profile = () => loaded(query);

  // a private profile seen from outside: plain, without the person's looks
  const locked = () => profileLocked(props.user, profile());

  // the person's chosen colours colour the whole dialog
  const theme = createProfileTheme(
    () => (locked() ? undefined : profile()?.bannerURL),
    () => props.user.id,
    () => (locked() ? undefined : themeColours(userStyleOf(props.user))),
    () => (locked() ? undefined : withDefaultAvatar(props.user.avatarURL)),
  );

  const style = () => (locked() ? undefined : userStyleOf(props.user));
  const framed = () => !!style()?.profile_frame;

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      bare
      unclipped={framed()}
      width={460}
    >
      <FramedCard
        fit
        class={framedBox()}
        frame={style()?.profile_frame}
        file={style()?.profile_frame_file}
      >
        <Layout
          data-sheet-edge
          style={theme()}
          data-framed={framed() || undefined}
        >
          <ProfileEffect effect={style()?.effect} file={style()?.effect_file} />
          <div class={main()} use:scrollable>
            <Profile.Banner
              size="full"
              user={props.user}
              member={props.member}
              locked={locked()}
              bannerUrl={profile()?.animatedBannerURL}
              onClick={
                profile()?.banner
                  ? () =>
                      openModal({
                        type: "image_viewer",
                        file: profile()!.banner!,
                      })
                  : undefined
              }
              onClickAvatar={(e) => {
                e.stopPropagation();
                if (props.user.avatar) {
                  openModal({ type: "image_viewer", file: props.user.avatar });
                }
              }}
              edge={
                <Profile.Actions
                  user={props.user}
                  member={props.member}
                  onClose={props.onClose}
                />
              }
            />

            <Details>
              <Profile.Identity
                user={props.user}
                member={props.member}
                size="full"
                locked={locked()}
              />
              <Profile.Body
                user={props.user}
                member={props.member}
                profile={profile()}
                loading={query.isLoading}
                failed={query.isError}
                onRetry={() => void query.refetch()}
                full
                bot={
                  props.user.bot ? { owner: props.user.bot.owner } : undefined
                }
                onClose={props.onClose}
              >
                <Show when={!props.user.self}>
                  <Profile.Note user={props.user} />
                </Show>
              </Profile.Body>
            </Details>

            {/* the last thing in the profile: it scrolls with the rest */}
            <Foot data-testid="profile-full-foot">
              <Show
                when={!props.user.self && props.user.relationship !== "Blocked"}
              >
                <Profile.Message
                  user={props.user}
                  member={props.member}
                  onClose={props.onClose}
                />
              </Show>
              <ProfileId user={props.user} />
            </Foot>
          </div>

          <Close
            type="button"
            data-dialog-close
            aria-label={t`Close`}
            title={t`Close (Esc)`}
            onClick={props.onClose}
          >
            <Icon name="x" size={18} />
          </Close>
        </Layout>
      </FramedCard>
    </Dialog>
  );
}

const Layout = styled("div", {
  base: {
    // (solid: the avatar ring uses it to cut the avatar out of the banner)
    "--profile-surface":
      "var(--z-dialog-bg, var(--z-bg-modal, var(--z-bg-raised)))",

    position: "relative",
    display: "flex",
    flexDirection: "column",
    background: "var(--profile-surface)",
    maxHeight: "min(760px, calc(100dvh - 98px))",
    minHeight: 0,

    // the window no longer clips when a frame reaches past it: the profile
    // keeps the window's corners itself. It is centred in the window, so it
    // leaves the frame's taller room on both ends, and 12 px past it; on a
    // phone it stands in from the screen's edges as a card (FramedCard's
    // margins below) and takes the height that leaves
    "&[data-framed]": {
      overflow: "hidden",
      borderRadius: "14px",
      maxHeight:
        "min(760px, calc(100dvh - 2 * max(var(--z-frame-top, 0px), var(--z-frame-bottom, 0px)) - 24px))",
      _phone: {
        height:
          "calc(100dvh - var(--z-frame-top, 0px) - var(--z-frame-bottom, 0px) - 24px - var(--z-safe-top) - var(--z-safe-bottom) - max(var(--keyboard-inset, 0px), env(keyboard-inset-height, 0px)))",
        maxHeight: "none",
        paddingBlockEnd: 0,
        boxShadow: "var(--z-popover-lift)",
      },
    },

    // edge to edge on a phone: `data-sheet-edge` takes the sheet's padding off
    _phone: {
      paddingBlockEnd: "var(--z-safe-bottom)",
      height:
        "calc(100dvh - 48px - var(--z-safe-top) - max(var(--keyboard-inset, 0px), env(keyboard-inset-height, 0px)))",
      maxHeight: "none",
    },
  },
});

/** The profile and its frame fill the window as the profile alone did */
const framedBox = cva({
  base: {
    flex: "1 1 auto",
    minHeight: 0,
    "& > [data-sheet-edge]": { flex: "1 1 auto" },
    _phone: {
      "&[data-framed]": {
        marginInline: "calc(var(--z-frame-x, 0px) + 12px)",
        marginBlockEnd:
          "calc(var(--z-frame-bottom, 0px) + 12px + var(--z-safe-bottom))",
      },
    },
  },
});

const main = cva({
  base: {
    flex: "1 1 auto",
    minHeight: 0,
    overflowY: "auto",
    overflowX: "hidden",
    overscrollBehavior: "contain",
    display: "flex",
    flexDirection: "column",
    "& > *": { flexShrink: 0 },
  },
});

const Details = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "4px 16px 12px",
  },
});

/** The end of the profile, after every section: a message box, then the ID */
const Foot = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "12px 16px 16px",
    // the line over the foot fades out at both ends, as in the desktop app
    position: "relative",
    "&::before": {
      content: '""',
      position: "absolute",
      top: 0,
      insetInline: "16px",
      height: "1px",
      background:
        "linear-gradient(90deg, transparent, var(--profile-line, var(--z-border-subtle)) 30%, var(--profile-line, var(--z-border-subtle)) 70%, transparent)",
    },
  },
});

const Close = styled("button", {
  base: {
    position: "absolute",
    top: "12px",
    insetInlineEnd: "12px",
    zIndex: 2,
    width: "32px",
    height: "32px",
    display: "grid",
    placeItems: "center",
    padding: 0,
    borderRadius: "var(--z-radius, 10px)",
    cursor: "pointer",
    // sits over the banner: white on dark glass, as the card's corner
    // buttons and the status on the banner's edge
    color: "white",
    border: "1px solid rgb(255 255 255 / 18%)",
    background: "color-mix(in srgb, #000 56%, transparent)",
    backdropFilter: "blur(12px) saturate(1.4)",
    "--z-icon-color": "currentColor",
    _hover: { background: "color-mix(in srgb, #000 68%, transparent)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    // phones: the profile is a sheet and closes as every sheet does (pulled
    // down, the back gesture, a tap outside); no close button on it (owner,
    // 2026-11-18). Still there for a screen reader and a keyboard.
    _phone: {
      // (!important: the phone rule for dialog close buttons sets 44 px so)
      width: "1px !important",
      height: "1px !important",
      overflow: "hidden",
      opacity: 0,
      pointerEvents: "none",
      _focusVisible: {
        width: "44px !important",
        height: "44px !important",
        opacity: 1,
        pointerEvents: "auto",
      },
    },
  },
});
