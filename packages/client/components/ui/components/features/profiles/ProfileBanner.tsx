import { JSX, Show, createEffect, createSignal, on } from "solid-js";

import { statusLine } from "@revolt/common/lib/statusWrite";
import { TextWithEmoji } from "@revolt/markdown/emoji/TextWithEmoji";
import { ServerMember, User } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { Avatar, UserStatus } from "../../design";

import { AvatarDecoration } from "./AvatarDecoration";
import { avatarTone, toneBanner } from "./avatarTone";
import { withDefaultAvatar } from "./sampleAvatars";
import { userStyleOf } from "./userStyle";

/**
 * Profile header: a fixed-height banner with the avatar overlapping its
 * bottom edge, and the status beside the avatar.
 *
 * [banner ............. corner]
 *  (avatar) (status)    [edge]
 */
export function ProfileBanner(props: {
  user: User;
  member?: ServerMember;
  bannerUrl?: string;
  size: "card" | "full";
  onClick?: (e: MouseEvent) => void;
  onClickAvatar?: (e: MouseEvent) => void;
  /** Controls drawn over the top-end corner of the banner */
  corner?: JSX.Element;
  /** Controls on the banner's bottom edge, beside the avatar */
  edge?: JSX.Element;
  /** A private profile: plain picture, no banner, decoration or status */
  locked?: boolean;
}) {
  const avatar = () =>
    props.member?.animatedAvatarURL ?? props.user.animatedAvatarURL;
  // official accounts are the system, not people: no online dot
  const official = () => props.user.official;
  // a private profile shows no online dot (like an official account)
  const noDot = () => official() || props.locked;
  const status = () =>
    props.locked
      ? undefined
      : statusLine(props.user.statusEmoji, props.user.status?.text);

  // no banner: the banner takes the colour of the picture (a themed profile
  // still shows its own colours, it sets --profile-banner-fallback)
  const [tone, setTone] = createSignal<string>();
  createEffect(
    on(
      // the picture people see: ours in place of the server's default
      () =>
        props.bannerUrl || props.locked
          ? undefined
          : withDefaultAvatar(props.user.avatarURL),
      (url) => {
        setTone(undefined);
        if (!url) return;
        void avatarTone(url).then((value) => {
          if (withDefaultAvatar(props.user.avatarURL) === url) setTone(value);
        });
      },
    ),
  );

  return (
    <Header
      data-size={props.size}
      style={{
        "--profile-avatar-banner": tone() ? toneBanner(tone()!) : undefined,
      }}
    >
      <Banner
        data-link={typeof props.onClick !== "undefined" || undefined}
        onClick={props.onClick}
        style={{
          "background-image":
            props.bannerUrl && !props.locked
              ? `url('${props.bannerUrl}')`
              : undefined,
        }}
      />
      <Show when={props.corner}>
        <Corner>{props.corner}</Corner>
      </Show>
      <AvatarRing>
        <AvatarDecoration
          decoration={
            props.locked ? undefined : userStyleOf(props.user)?.decoration
          }
          file={
            props.locked ? undefined : userStyleOf(props.user)?.decoration_file
          }
          size={props.size === "full" ? 84 : 80}
          live
        >
          <Avatar
            src={avatar()}
            fallback={props.user.displayName}
            size={props.size === "full" ? 84 : 80}
            holepunch={noDot() ? undefined : "bottom-right"}
            onClick={props.onClickAvatar}
            interactive={
              !!props.onClickAvatar &&
              (props.size === "card" || !!props.user.avatar)
            }
            overlay={
              noDot() ? undefined : (
                <UserStatus.Graphic status={props.user.presence} />
              )
            }
          />
        </AvatarDecoration>
      </AvatarRing>
      <Edge>
        <StatusSlot>
          <Show when={status()}>
            {/* the tooltip is the text: a custom emoji's code means nothing */}
            <Thought>
              <Puff />
              <Puff data-large />
              <Bubble
                data-testid="profile-status-bubble"
                title={props.user.status?.text ?? undefined}
              >
                {/* its own direction, so a long line is cut at its end */}
                <span dir="auto">
                  <TextWithEmoji content={status()} />
                </span>
              </Bubble>
            </Thought>
          </Show>
        </StatusSlot>
        <Show when={props.edge}>
          <EdgeActions>{props.edge}</EdgeActions>
        </Show>
      </Edge>
    </Header>
  );
}

const Header = styled("div", {
  base: {
    position: "relative",
    flexShrink: 0,
    userSelect: "none",
    // the card's banner is 3:1 of its 360 px, or of the phone's width
    "--banner-height": "120px",
    "--avatar-ring": "88px",
    _phone: { "--banner-height": "calc(100vw / 3)" },
    "--header-inset": "16px",

    "&[data-size='full']": {
      // 3:1 of the dialog's 460 px
      "--banner-height": "152px",
      "--avatar-ring": "92px",
      "--header-inset": "16px",
      // a phone has 16 px gutters and a banner 3:1 of its width
      _phone: {
        "--banner-height": "calc(100vw / 3)",
        "--header-inset": "16px",
      },
    },
  },
});

const Banner = styled("div", {
  base: {
    height: "var(--banner-height)",
    backgroundColor: "var(--profile-banner-bg, var(--z-bg-raised))",
    // no banner: a wash of the accent, not grey (or, on a themed profile,
    // the profile's own colours show through)
    backgroundImage:
      "var(--profile-banner-fallback, var(--profile-avatar-banner, linear-gradient(135deg, color-mix(in srgb, var(--z-accent) 55%, var(--z-bg-raised)), color-mix(in srgb, var(--z-accent) 18%, var(--z-bg-app)))))",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",

    "&[data-link]": {
      cursor: "pointer",
    },
  },
});

const Corner = styled("div", {
  base: {
    position: "absolute",
    top: "12px",
    insetInlineEnd: "12px",
    display: "flex",
    gap: "8px",
    zIndex: 2,
  },
});

const AvatarRing = styled("div", {
  base: {
    position: "absolute",
    // the ring starts on the text's edge: a decoration around the avatar
    // then keeps clear of the card's own edge
    insetInlineStart: "var(--header-inset)",
    top: "calc(var(--banner-height) - var(--avatar-ring) / 2)",
    width: "var(--avatar-ring)",
    height: "var(--avatar-ring)",
    display: "grid",
    placeItems: "center",
    borderRadius: "50%",
    // ring in the surface colour separates the avatar from the banner
    background: "var(--profile-ring, var(--z-bg-popover))",
    // disc behind the status dot when it sits above a decoration
    "--avatar-status-ring": "var(--profile-ring, var(--z-bg-popover))",
  },
});

/** Starts after the avatar; the avatar's lower half hangs into this row */
const Edge = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: "8px",
    paddingBlockStart: "8px",
    paddingInlineStart: "calc(var(--header-inset) + var(--avatar-ring) + 8px)",
    paddingInlineEnd: "var(--header-inset)",
    minHeight: "calc(var(--avatar-ring) / 2 + 8px)",
  },
});

const StatusSlot = styled("div", {
  base: {
    flex: "1 1 120px",
    minWidth: 0,
  },
});

/**
 * The status as a thought (owner, 2026-12-18): two dots rise from the picture
 * to a round cloud, the small one lowest, across the banner's edge.
 */
const Thought = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-end",
    width: "fit-content",
    maxWidth: "100%",
    marginBlockStart: "-24px",
  },
});

/** The dark glass of the status and its dots; 56 % reads on any banner */
const Puff = styled("i", {
  base: {
    flexShrink: 0,
    width: "6px",
    height: "6px",
    marginInlineEnd: "3px",
    borderRadius: "50%",
    border: "1px solid rgb(255 255 255 / 18%)",
    background: "color-mix(in srgb, #000 56%, transparent)",
    "&[data-large]": {
      width: "10px",
      height: "10px",
      marginInlineEnd: "4px",
      marginBlockEnd: "7px",
    },
  },
});

const Bubble = styled("p", {
  base: {
    minWidth: 0,
    margin: 0,
    "& > span": {
      display: "block",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
    marginBlockEnd: "12px",
    paddingBlock: "5px",
    paddingInline: "14px",
    overflow: "hidden",
    // a cloud: round ends, tighter toward the dots
    borderRadius: "14px",
    borderEndStartRadius: "8px",
    // dark glass over the banner's edge: the banner and the card show
    // through, frosted, instead of a block of another colour (owner,
    // 2026-11-29); dark enough that white text reads on a pale banner
    border: "1px solid rgb(255 255 255 / 18%)",
    background: "color-mix(in srgb, #000 56%, transparent)",
    backdropFilter: "blur(12px) saturate(1.4)",
    fontSize: "12px",
    lineHeight: "16px",
    color: "#ffffff",
    textShadow: "0 1px 2px rgb(0 0 0 / 35%)",
    userSelect: "text",
  },
});

const EdgeActions = styled("div", {
  base: {
    marginInlineStart: "auto",
    maxWidth: "100%",
  },
});
