import { Match, Show, Suspense, Switch } from "solid-js";

import { File, ImageEmbed, Message, VideoEmbed } from "@zrzur/sdk/solid";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { MessageContextMenu, useMessage } from "@revolt/app";
import { lazy } from "@revolt/common/lib/lazyPart";
import {
  isAnimatedPicture,
  pictureShown,
  saveData,
  smallPreviewUrl,
  smallPreviews,
} from "@revolt/common/lib/saveData";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import { Column } from "@revolt/ui/components/layout";
import { SizedContent, Spoiler } from "@revolt/ui/components/utils";

import { FileInfo } from "./FileInfo";
import { HeldMedia } from "./HeldMedia";
import { MediaPlayer } from "./LazyMediaPlayer";
import { messagePictureUrl } from "./messagePictures";
import { SensitiveMedia } from "./SensitiveMedia";
import { TextFile } from "./TextFile";
import { isTextAttachment } from "./textPreview";
import { isVoiceMessageName, playableVoiceSrc } from "./voiceName";

/**
 * The voice note and song player loads when one is on screen, not with the
 * app: it took the app's first download over its limit for 26.3.3
 */
const VoiceMessage = lazy(() =>
  import("./VoiceMessage").then((module) => ({
    default: module.VoiceMessage,
  })),
);

/** The player's own pill while its code arrives: nothing moves after */
const VoicePlaceholder = styled("div", {
  base: {
    width: "min(320px, 100%)",
    height: "48px",
    borderRadius: "999px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-raised)",
  },
});

/**
 * List of attachments
 */
export const AttachmentContainer = styled(Column, {
  base: {
    gap: "8px",
    padding: "8px 12px",
    borderRadius: "var(--z-box-radius)",
    color: "var(--z-fg-primary)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    alignSelf: "start",
    width: "420px",
    maxWidth: "100%",
    overflow: "hidden",

    "& audio": {
      width: "100%",
    },
  },
  variants: {
    dynamic: {
      grow: {
        width: "auto",
        minWidth: "min(420px, 100%)",
      },
      shrink: {
        width: "auto",
        maxWidth: "min(420px, 100%)",
      },
    },
  },
});

/**
 * Render a given list of files
 */
export function Attachment(props: { file: File; message?: Message }) {
  const { openModal } = useModals();
  const { reactPicker } = useMessage();
  const instance = useInstance();
  // Save data: the small still preview where the media server makes one,
  // a placeholder with the size where it does not; the picture on a tap
  const shown = () =>
    pictureShown(saveData(), smallPreviews(instance.mediaUrl), props.file);

  return (
    <Switch fallback={`Could not render ${props.file.metadata.type}!`}>
      <Match
        when={
          // the media server may label recorded WebM audio as a plain file
          isVoiceMessageName(props.file.filename) &&
          (props.file.metadata.type === "Audio" ||
            props.file.metadata.type === "Video" ||
            props.file.metadata.type === "File")
        }
      >
        <Suspense fallback={<VoicePlaceholder aria-hidden="true" />}>
          <VoiceMessage
            // the AAC copy where the browser can't play the recording
            src={playableVoiceSrc(props.file.originalUrl, {
              contentType: props.file.contentType,
              name: props.file.filename,
            })}
            channelId={props.message?.channelId}
            contextMenu={() => (
              <MessageContextMenu
                message={props.message}
                reactPicker={reactPicker}
                file={props.file}
              />
            )}
          />
        </Suspense>
      </Match>
      <Match when={props.file.metadata.type === "Image"}>
        <SizedContent
          width={(props.file.metadata as ImageEmbed).width}
          height={(props.file.metadata as ImageEmbed).height}
        >
          <Show when={props.file.isSpoiler}>
            <Spoiler contentType="Image" />
          </Show>
          <HeldMedia
            held={shown() !== "full"}
            kind={isAnimatedPicture(props.file) ? "gif" : "picture"}
            id={props.file.id}
            size={props.file.size}
            preview={
              shown() === "small"
                ? smallPreviewUrl(props.file.previewUrl)
                : undefined
            }
          >
            <SensitiveMedia
              url={messagePictureUrl(props.file) ?? ""}
              message={props.message}
            >
              <img
                alt={props.file.filename ?? ""}
                class={arrivingPicture}
                // a picture the browser already has (a message that waited
                // for its pictures, see `messagePictures.ts`, or one seen
                // before) shows at once: waiting for its load event, then
                // fading in, flashed the empty box with every new message
                ref={(image) =>
                  queueMicrotask(() => {
                    if (image.complete && image.naturalWidth > 0) {
                      image.setAttribute("data-instant", "");
                      image.setAttribute("data-loaded", "");
                    }
                  })
                }
                // the picture fades in once it has arrived, from the grey of
                // its place (owner, 2026-11-29); a failed one shows at once
                onLoad={(event) =>
                  event.currentTarget.setAttribute("data-loaded", "")
                }
                onError={(event) =>
                  event.currentTarget.setAttribute("data-loaded", "")
                }
                onClick={() =>
                  openModal({
                    type: "image_viewer",
                    file: props.file,
                  })
                }
                loading="lazy"
                src={messagePictureUrl(props.file)}
                use:floating={{
                  contextMenu: () => (
                    <MessageContextMenu
                      message={props.message}
                      reactPicker={reactPicker}
                      file={props.file}
                    />
                  ),
                }}
              />
            </SensitiveMedia>
          </HeldMedia>
        </SizedContent>
      </Match>
      <Match when={props.file.metadata.type === "Video"}>
        <SizedContent
          width={(props.file.metadata as VideoEmbed).width}
          height={(props.file.metadata as VideoEmbed).height}
        >
          <Show when={props.file.isSpoiler}>
            <Spoiler contentType="Video" />
          </Show>
          <MediaPlayer
            kind="video"
            src={props.file.originalUrl}
            contextMenu={() => (
              <MessageContextMenu
                message={props.message}
                reactPicker={reactPicker}
                file={props.file}
              />
            )}
          />
        </SizedContent>
      </Match>
      <Match when={props.file.metadata.type === "Audio"}>
        {/* songs and other audio share the voice note's look */}
        <Suspense fallback={<VoicePlaceholder aria-hidden="true" />}>
          <VoiceMessage
            src={props.file.originalUrl}
            title={props.file.filename ?? ""}
            detail={props.file.humanReadableSize}
            download={props.file.originalUrl}
            channelId={props.message?.channelId}
            // a real waveform needs the whole file; skip it for big files,
            // and for every file while saving data
            decode={!saveData() && (props.file.size ?? 0) <= 15_000_000}
            contextMenu={() => (
              <MessageContextMenu
                message={props.message}
                reactPicker={reactPicker}
                file={props.file}
              />
            )}
          />
        </Suspense>
      </Match>
      {/* text first: a .txt from a bot or another app may be a plain File */}
      <Match when={isTextAttachment(props.file)}>
        <AttachmentContainer dynamic="grow">
          <FileInfo file={props.file} />
          <TextFile file={props.file} />
        </AttachmentContainer>
      </Match>
      <Match when={props.file.metadata.type === "File"}>
        <AttachmentContainer dynamic="shrink">
          <FileInfo file={props.file} />
        </AttachmentContainer>
      </Match>
    </Switch>
  );
}

/** A picture in a message: hidden until it arrives, then fading in */
const arrivingPicture = css({
  cursor: "pointer",
  opacity: 0,
  "&[data-loaded]": {
    opacity: 1,
    animation: "zImageIn 280ms cubic-bezier(0.2, 0, 0, 1)",
  },
  "&[data-instant]": { animation: "none" },
  _motionReduce: { "&[data-loaded]": { animation: "none" } },
});
