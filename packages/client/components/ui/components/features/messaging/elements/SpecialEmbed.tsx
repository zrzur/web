import { saveData } from "@revolt/common/lib/saveData";
import { Show, createSignal } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import type { WebsiteEmbed } from "@zrzur/sdk/solid";

import { styled } from "styled-system/jsx";

import { useTabs } from "@revolt/app/interface/desktop/tabs/TabsContext";
import { useFeature } from "@revolt/app/interface/features";
import { useNavigate } from "@revolt/routing";
import {
  startVideo,
  videoFromEmbed,
  videoPath,
} from "@revolt/state/stores/videoPlace";
import { SizedContent } from "@revolt/ui/components/utils";
import { fitMessageMedia } from "@revolt/ui/components/utils/mediaSize";
import { Icon } from "@revolt/ui/icons/Icon";

import { SpecialEmbedPlaceholder } from "./SpecialEmbedPlaceholder";
import {
  allowMediaPlayer,
  alwaysLoadMediaPlayers,
  isMediaPlayerAllowed,
  playerKey,
  playerProvider,
  startOnClick,
} from "./embedSettings";

/**
 * Special Embed: a player from another site (YouTube, Twitch, Spotify, ...).
 *
 * The iframe is created only after a click on "Load", or at once when the
 * person allowed this site before (or turned on "Always load media players
 * from other sites"). Before that no request goes to the provider.
 *
 * A player that loads by itself shows stopped: its address turns autoplay
 * off and the frame gets no autoplay permission, so nothing plays (live
 * streams included) until the person presses play inside it. Only a player
 * created by a press on "Load" starts at once.
 */
export function SpecialEmbed(props: {
  embed: WebsiteEmbed;
  /** Shown on its own, without the link card: the placeholder names the site */
  standalone?: boolean;
}) {
  const [clicked, setClicked] = createSignal(false);

  /**
   * Determine the media size
   */
  function getSize() {
    const special = props.embed.specialContent!;

    let width = 0,
      height = 0;
    switch (special.type) {
      case "YouTube": {
        width = props.embed.video?.width ?? 1280;
        height = props.embed.video?.height ?? 720;
        break;
      }
      case "Twitch": {
        width = 1280;
        height = 720;
        break;
      }
      case "Spotify": {
        width = 420;
        height = 355;
        break;
      }
      case "Soundcloud": {
        width = 480;
        height = 460;
        break;
      }
      case "Bandcamp": {
        width = props.embed.video?.width ?? 1280;
        height = props.embed.video?.height ?? 720;
        break;
      }
      case "Streamable": {
        width = props.embed.video?.width ?? 1280;
        height = props.embed.video?.height ?? 720;
        break;
      }
      case "AppleMusic": {
        width = 450;
        height = special.track_id ? 175 : 450;
        break;
      }
      case "Player": {
        width = special.width;
        height = special.height;
        break;
      }
    }

    return { width, height };
  }

  /** the SDK has no address for Apple Music, so build it here */
  function playerUrl() {
    const special = props.embed.specialContent;
    if (special?.type === "AppleMusic") {
      const url = new URL(
        `https://embed.music.apple.com/us/album/${encodeURIComponent(special.album_id)}`,
      );
      if (special.track_id) url.searchParams.set("i", special.track_id);
      return url.toString();
    }
    return props.embed.embedURL;
  }

  const provider = () =>
    playerProvider(playerKey(props.embed.specialContent) ?? "") ?? {
      name: props.embed.siteName ?? "",
      company: props.embed.siteName ?? "",
    };

  const loaded = () =>
    clicked() ||
    alwaysLoadMediaPlayers() ||
    isMediaPlayerAllowed(playerKey(props.embed.specialContent));

  return (
    // the button sits under the player, never beside it: in a row the
    // embed around it gave it the player's side and wrapped its words
    <PlayerColumn>
      <Player />
      <WatchLarge embed={props.embed} />
    </PlayerColumn>
  );

  function Player() {
    return (
      <Show
        when={loaded()}
        fallback={
          // as wide as the player will be, but as tall as its words need: at
          // the player's own height a narrow screen cut off Load and the link
          <PlaceholderFrame
            style={{
              width: `${fitMessageMedia(getSize().width, getSize().height).width}px`,
            }}
          >
            <SpecialEmbedPlaceholder
              provider={provider().name}
              company={provider().company}
              title={props.embed.title ?? undefined}
              // the embed around the card shows the site name and the title
              heading={props.standalone || !props.embed.siteName}
              // proxied by our own link proxy, never the provider's address;
              // left out while saving data (the words are enough to decide)
              thumbnail={saveData() ? undefined : props.embed.image?.proxiedURL}
              onLoad={() => {
                setClicked(true);
                allowMediaPlayer(playerKey(props.embed.specialContent));
              }}
            />
          </PlaceholderFrame>
        }
      >
        <SizedContent width={getSize()?.width} height={getSize()?.height}>
          <iframe
            loading="lazy"
            scrolling="no"
            allowfullscreen
            allowtransparency
            frameborder={0}
            // every player from another site is fenced in: no forms (no fake
            // sign-in), no way to move this tab elsewhere, no downloads, no
            // camera, microphone, location or payments. Autoplay only for the
            // player the person just asked for with "Load".
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
            allow={`${clicked() ? "autoplay; " : ""}fullscreen; encrypted-media; picture-in-picture; clipboard-write`}
            referrerpolicy="strict-origin-when-cross-origin"
            src={clicked() ? startOnClick(playerUrl()) : playerUrl()}
          />
        </SizedContent>
      </Show>
    );
  }
}

/**
 * A video of a site the video page plays opens large on its own page (proposal 0040): in
 * a new tab while tabs are on, else in place of the conversation
 */
function WatchLarge(props: { embed: WebsiteEmbed }) {
  const tabs = useTabs();
  const navigate = useNavigate();
  const on = useFeature("advanced:video_tab");
  const video = () =>
    on() &&
    videoFromEmbed(
      (props.embed.specialContent ?? { type: "None" }) as {
        type: string;
        id?: string;
        content_type?: string;
      },
      props.embed.originalUrl ?? props.embed.url,
    );
  return (
    <Show when={video()}>
      {(current) => (
        <WatchButton
          type="button"
          onClick={() => {
            const path = videoPath(current());
            startVideo(path);
            if (!tabs?.enabled() || !tabs.openPath(path)) navigate(path);
          }}
        >
          <Icon name="play" size={14} />
          <Show when={tabs?.enabled()} fallback={<Trans>Watch large</Trans>}>
            <Trans>Watch in a new tab</Trans>
          </Show>
        </WatchButton>
      )}
    </Show>
  );
}

const WatchButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "4px 10px",
    height: "28px",
    whiteSpace: "nowrap",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "6px",
    background: "transparent",
    color: "var(--z-fg-muted)",
    font: "inherit",
    fontSize: "13px",
    cursor: "pointer",
    width: "fit-content",
    "&:hover": { color: "var(--z-fg-primary)", background: "var(--z-hover)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

const PlayerColumn = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "6px",
    maxWidth: "100%",
    minWidth: 0,
  },
});

const PlaceholderFrame = styled("div", {
  base: {
    maxWidth: "100%",
    minHeight: "120px",
    display: "grid",
    overflow: "hidden",
    borderRadius: "var(--borderRadius-md)",
  },
});
