/**
 * The video page (proposal 0040): one video, live channel, clip, short,
 * post or song from a site that offers a player to other apps (the list is
 * in videoPlace.ts), large, in a tab, split view or a part of the Screen
 * layout. Without a video (`/video`) it asks for a link.
 *
 * The player is the same fenced frame as a player in a message (no forms,
 * no way to move this page, no camera or microphone). Its address is built
 * from the site and the id only (videoPlace.ts), never taken from a link.
 *
 * Memory: one frame, made only when the page is shown; a hidden tab keeps
 * its address only, so its player is gone until the tab comes back.
 */
import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useLocation, useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import {
  type LinkVerdict,
  readVideoLink,
  startVideo,
  videoFromPath,
  videoPath,
  videoPlayer,
  videoShape,
  videoSiteName,
  videoSitesByGroup,
  videoStarted,
} from "@revolt/state/stores/videoPlace";
import { Button, Header } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { HeaderIcon } from "../common/CommonHeader";

/**
 * One video plays at a time in the whole app (Maher, 2026-12-14): two video
 * pages side by side (split view, parts) never play together. The page
 * that opened or got a video last has the player; the other one shows a
 * button to play its video there instead (as the in-app browser's one view,
 * BrowsePage.tsx). A page that goes away frees the player only while it
 * still has it.
 */
const [playing, setPlaying] = createSignal<symbol>();

export function VideoPage() {
  const location = useLocation();
  const video = createMemo(() => videoFromPath(location.pathname));
  return (
    <Base>
      <Show when={video()} fallback={<VideoAsk />}>
        {(current) => {
          const { t } = useLingui();
          const me = Symbol("video page");
          const mine = () => playing() === me;
          const claim = () => setPlaying(me);
          // a video opened here (or another one in its place): this page
          // takes the one player
          createEffect(on(() => videoPath(current()), claim));
          onCleanup(() => {
            if (mine()) setPlaying(undefined);
          });
          const src = () =>
            videoPlayer(
              current(),
              window.location.hostname,
              videoStarted(videoPath(current())),
            );
          return (
            <>
              <Header placement="primary">
                <HeaderIcon>
                  <Icon name="play" size={22} />
                </HeaderIcon>
                <Title dir="auto">{videoSiteName(current())}</Title>
              </Header>
              <Stage data-shape={videoShape(current())}>
                <Show
                  when={mine()}
                  fallback={
                    <Here
                      type="button"
                      onClick={() => {
                        // a press here: it plays at once
                        startVideo(videoPath(current()));
                        claim();
                      }}
                    >
                      <Icon name="play" size={20} />
                      <Trans>Show here</Trans>
                    </Here>
                  }
                >
                  <iframe
                    title={t`${videoSiteName(current())} video`}
                    src={src()}
                    allowfullscreen
                    frameborder={0}
                    // as a player in a message (SpecialEmbed.tsx): fenced in
                    sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
                    allow="autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write"
                    referrerpolicy="strict-origin-when-cross-origin"
                  />
                </Show>
              </Stage>
            </>
          );
        }}
      </Show>
    </Base>
  );
}

/** No video yet: a link to paste, and the sites that play here */
function VideoAsk() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const [link, setLink] = createSignal("");
  const [verdict, setVerdict] = createSignal<LinkVerdict>();
  const groups = videoSitesByGroup();

  /** Play it, or say why not */
  const watch = (text: string) => {
    const read = readVideoLink(text);
    if (read.kind !== "video") {
      setVerdict(read);
      return;
    }
    const path = videoPath(read.video);
    startVideo(path);
    navigate(path);
  };

  return (
    <>
      <Header placement="primary">
        <HeaderIcon>
          <Icon name="play" size={22} />
        </HeaderIcon>
        <Title>
          <Trans>Video</Trans>
        </Title>
      </Header>
      <Scroll>
        <Ask
          onSubmit={(event) => {
            event.preventDefault();
            watch(link());
          }}
        >
          <Icon name="play" size={40} />
          <h2>
            <Trans>Watch a video here</Trans>
          </h2>
          <p>
            <Trans>
              Paste a link to a video, a live channel or a song. It plays here,
              and the chat stays beside it.
            </Trans>
          </p>
          <Field>
            <input
              type="url"
              dir="ltr"
              value={link()}
              autofocus
              aria-label={t`Video link`}
              aria-invalid={!!verdict()}
              aria-describedby="video-link-verdict"
              placeholder="https://…"
              onInput={(event) => {
                setLink(event.currentTarget.value);
                setVerdict(undefined);
              }}
              // a pasted link plays at once, no second click
              onPaste={(event) => {
                const text = event.clipboardData?.getData("text") ?? "";
                if (readVideoLink(text).kind === "video") {
                  event.preventDefault();
                  setLink(text.trim());
                  watch(text);
                }
              }}
            />
            <Button type="submit" variant="filled" isDisabled={!link().trim()}>
              <Trans>Watch</Trans>
            </Button>
          </Field>
          <Verdict id="video-link-verdict" role="alert">
            <Switch>
              <Match when={verdict()?.kind === "no-player" && verdict()}>
                {(no) => (
                  <Trans>
                    {(no() as { name: string }).name} does not let other apps
                    play its videos. Watch it on the site itself.
                  </Trans>
                )}
              </Match>
              <Match when={verdict()?.kind === "short"}>
                <Trans>
                  This is a short link. Open it once, then paste the full
                  address.
                </Trans>
              </Match>
              <Match when={verdict()?.kind === "unknown"}>
                <Trans>This link is not from a site that can play here.</Trans>
              </Match>
            </Switch>
          </Verdict>
        </Ask>
        <Sites aria-label={t`Sites that play here`}>
          <SiteGroup
            title={<Trans>Videos</Trans>}
            names={groups.video}
            icon="play"
          />
          <SiteGroup
            title={<Trans>Live and clips</Trans>}
            names={groups.live}
            icon="screencast"
          />
          <SiteGroup
            title={<Trans>Short videos</Trans>}
            names={groups.short}
            icon="device-mobile"
          />
          <SiteGroup
            title={<Trans>Music and podcasts</Trans>}
            names={groups.audio}
            icon="music-note"
          />
        </Sites>
      </Scroll>
    </>
  );
}

/** One group of sites: a heading and the names, as they are spelled */
function SiteGroup(props: {
  title: unknown;
  names: string[];
  icon: "play" | "screencast" | "device-mobile" | "music-note";
}) {
  return (
    <Group>
      <h3>
        <Icon name={props.icon} size={16} />
        <span>{props.title as never}</span>
      </h3>
      <ul>
        <For each={props.names}>
          {(name) => (
            <li>
              <bdi>{name}</bdi>
            </li>
          )}
        </For>
      </ul>
    </Group>
  );
}

const Base = styled("div", {
  base: {
    width: "100%",
    minWidth: 0,
    minHeight: 0,
    flexGrow: 1,
    display: "flex",
    flexDirection: "column",
    background: "var(--z-bg-chat)",
    containerType: "inline-size",
    containerName: "video-page",
  },
});

const Title = styled("span", {
  base: {
    flexShrink: 0,
    fontWeight: 600,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

/**
 * The player, laid out for what it shows: a wide video fills the page, a
 * short (9:16) takes the page's height, a song is a strip, a post a column
 */
/** The other video page's player: play this one here instead */
const Here = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    padding: "8px 14px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    font: "inherit",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-input, var(--z-bg-chat))",
    transition: "transform 0.12s ease-out",
    _active: { transform: "scale(0.97)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const Stage = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    overflow: "auto",
    // black around the player, as in a cinema (Maher, 2026-12-14): the
    // video fits edge to edge, 16:9, and the rest of the stage is black
    background: "#000",
    // the stage is the measure of the player
    containerType: "size",
    "& iframe": {
      width: "100%",
      height: "100%",
      border: "none",
      background: "#000",
    },
    // as large as fits, always 16:9: the player's controls stay under
    // the picture in a narrow view too
    '&[data-shape="wide"] iframe': {
      width: "min(100cqw, 100cqh * 16 / 9)",
      height: "auto",
      aspectRatio: "16 / 9",
    },
    // as large as fits, always 9:16
    '&[data-shape="tall"] iframe': {
      width: "min(100cqw, 100cqh * 9 / 16)",
      height: "auto",
      aspectRatio: "9 / 16",
    },
    '&[data-shape="audio"]': {
      background: "var(--z-bg-chat)",
      padding: "24px",
    },
    '&[data-shape="audio"] iframe': {
      width: "min(720px, 100%)",
      height: "min(420px, 100%)",
      borderRadius: "12px",
    },
    '&[data-shape="post"]': {
      background: "var(--z-bg-chat)",
      alignItems: "stretch",
    },
    '&[data-shape="post"] iframe': { width: "min(560px, 100%)" },
  },
});

const Scroll = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "28px",
    padding: "40px 16px",
  },
});

const Ask = styled("form", {
  base: {
    marginTop: "auto",
    width: "min(560px, 100%)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "10px",
    color: "var(--z-fg-muted)",
    "& h2": {
      margin: 0,
      fontSize: "20px",
      fontWeight: 650,
      color: "var(--z-fg-primary)",
    },
    "& p": { margin: "0 0 6px", lineHeight: 1.5 },
  },
});

const Field = styled("div", {
  base: {
    width: "100%",
    display: "flex",
    gap: "8px",
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "40px",
      padding: "0 12px",
      borderRadius: "8px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-input, var(--z-bg-shell))",
      color: "var(--z-fg-primary)",
      font: "inherit",
      _focusVisible: { outline: "2px solid var(--z-focus)", outlineOffset: 0 },
      '&[aria-invalid="true"]': { borderColor: "var(--z-danger, #e5484d)" },
    },
    // as tall as the field, with the same corners
    "& > button": { height: "40px", borderRadius: "8px", flexShrink: 0 },
  },
});

const Verdict = styled("div", {
  base: {
    minHeight: "20px",
    color: "var(--z-danger, #e5484d)",
    fontSize: "13px",
    lineHeight: 1.5,
  },
});

const Sites = styled("section", {
  base: {
    marginBottom: "auto",
    width: "min(720px, 100%)",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "18px",
    paddingTop: "20px",
    borderTop: "1px solid var(--z-border-subtle)",
  },
});

const Group = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& h3": {
      margin: 0,
      display: "flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
    },
    "& ul": {
      margin: 0,
      padding: 0,
      listStyle: "none",
      display: "flex",
      flexWrap: "wrap",
      gap: "6px",
    },
    "& li": {
      padding: "3px 8px",
      borderRadius: "6px",
      border: "1px solid var(--z-border-subtle)",
      fontSize: "12px",
      color: "var(--z-fg-primary)",
    },
  },
});
