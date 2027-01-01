import { For, Match, Show, Switch, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import {
  type TextEmbedField,
  TextEmbed as TextEmbedClass,
  WebsiteEmbed,
} from "@zrzur/sdk/solid";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Markdown, renderSimpleMarkdown } from "@revolt/markdown";
import { RenderAnchor } from "@revolt/markdown/plugins/anchors";
import { useModals } from "@revolt/modal";
import { Text } from "@revolt/ui/components/design";
import { Column } from "@revolt/ui/components/layout";
import {
  OverflowingText,
  SizedContent,
  Time,
} from "@revolt/ui/components/utils";

import { MessageContextMenu } from "@revolt/app";
import {
  holdsLinkMedia,
  pictureShown,
  saveData,
  smallPreviewUrl,
  smallPreviews,
} from "@revolt/common/lib/saveData";
import { useInstance } from "@revolt/instance";
import { Attachment } from "./Attachment";
import { LiveProgressBar, TextProgressBar } from "./EmbedProgressBar";
import { HeldMedia } from "./HeldMedia";
import { MediaPlayer } from "./LazyMediaPlayer";
import { SpecialEmbed } from "./SpecialEmbed";
import { embedColour } from "./embedColour";
import { isPlayerEmbed } from "./embedSettings";
import { splitDescription } from "./progressBar";

/**
 * The room a card has. A card has one layout in every room: under 400 px it
 * is drawn smaller as a whole, in steps of 5 % down to 75 % (70 % under
 * 250 px), never laid out in another way. The desktop app does the same (`card_scale`).
 */
const Room = styled("div", {
  base: {
    width: "100%",
    minWidth: 0,
    containerType: "inline-size",
    containerName: "card",
  },
});

/** Everything above the large picture, the small picture at its end */
const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "16px",
    minWidth: 0,
    "&:empty": { display: "none" },
  },
});

/** The small picture's place: nothing of it gives way to long words */
const Thumb = styled("div", {
  base: { flexShrink: 0 },
});

/**
 * An embed: 16 all round, as wide as its large picture (432) or up to 516
 * for words, the corners of a bot's card, and a 4 px stripe on the start
 * edge (the side of the app's language, whatever the bot writes in; each
 * text keeps its own reading order): straight inside, cut only by the card's corners (a thick border
 * would thin out and curve along them). Grey when the embed has no colour.
 */
const Base = styled("div", {
  base: {
    position: "relative",
    overflow: "hidden",
    width: "fit-content",

    display: "flex",
    maxWidth: "calc(min(100%, 516px))",
    padding: "16px",
    paddingInlineStart: "17px",
    borderRadius: "8px",
    color: "var(--z-fg-secondary)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    // the stripe stands in the start border's place
    borderInlineStart: "0 !important",
    fontSize: "13px",
    lineHeight: "20px",
    "&[data-large]": { maxWidth: "calc(min(100%, 432px))" },
    "@container card (width < 400px)": { zoom: 0.95 },
    "@container card (width < 380px)": { zoom: 0.9 },
    "@container card (width < 360px)": { zoom: 0.85 },
    "@container card (width < 340px)": { zoom: 0.8 },
    "@container card (width < 320px)": { zoom: 0.75 },
    "@container card (width < 250px)": { zoom: 0.7 },
    _before: {
      content: '""',
      position: "absolute",
      insetBlock: 0,
      insetInlineStart: 0,
      width: "4px",
      // never the shorthand: a colour only, no picture
      backgroundColor: "var(--embed-colour, var(--z-border-strong))",
    },
  },
});

const Author = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    "& a": { color: "inherit" },
  },
});

const SmallIcon = styled("img", {
  base: {
    width: "20px",
    height: "20px",
    borderRadius: "50%",
    objectFit: "cover",
    flexShrink: 0,
  },
});

const FieldRow = styled("div", {
  base: {
    display: "grid",
    gap: "8px",
  },
});

const Field = styled("div", {
  base: {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});

const FieldName = styled("div", {
  base: {
    fontSize: "14px",
    lineHeight: "18px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    wordWrap: "break-word",
    // a name of one endless word gives way; any other keeps its words whole
    "&[data-long]": { overflowWrap: "anywhere" },
    "& img": { verticalAlign: "middle" },
  },
});

/** A field's words never widen its column */
const FieldValue = styled("div", {
  base: { width: 0, minWidth: "100%" },
});

const Footer = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "12px",
    color: "var(--z-fg-tertiary, var(--z-fg-secondary))",
  },
});

const InformationRow = styled("div", {
  base: {
    display: "flex",
    flexDirection: "row",
    width: "100%",
    alignItems: "center",
    gap: "var(--gap-md)",
  },
});

const Favicon = styled("img", {
  base: {
    width: "14px",
    height: "14px",
    flexShrink: 0,
  },
});

/** A large embed image given by web address */
const EmbedImage = styled("img", {
  base: {
    display: "block",
    maxWidth: "100%",
    maxHeight: "320px",
    borderRadius: "10px",
  },
});

const PreviewImage = styled("img", {
  base: {
    maxWidth: "88px",
    maxHeight: "88px",
    objectFit: "cover",
    borderRadius: "6px",
  },
});

const Title = styled("span", {
  base: {
    minWidth: 0,
    flexShrink: 1,

    fontSize: "16px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    // only a title that is a link takes the link colour
    "&[data-link]": { color: "var(--z-link) !important" },
    "& img": { verticalAlign: "middle" },
    // all its words, on as many lines as it takes
    overflowWrap: "anywhere",
    "& *": { whiteSpace: "normal" },
  },
});

const Content = styled(Column, {
  base: {
    minWidth: 0,
  },
});

/**
 * Group fields into rows: up to three inline fields share a row,
 * any other field takes a row of its own
 */
function fieldRows(fields: TextEmbedField[]) {
  const rows: TextEmbedField[][] = [];
  for (const field of fields) {
    const last = rows[rows.length - 1];
    if (field.inline && last && last[0].inline && last.length < 3) {
      last.push(field);
    } else {
      rows.push([field]);
    }
  }
  return rows;
}

const Description = styled("div", {
  base: {
    // the size of message text: embeds are read as much as messages
    fontSize: "14px",
    lineHeight: "20px",
    overflow: "hidden",
    wordWrap: "break-word",
    // folded: about twelve lines, fading out
    "&[data-folded]": {
      maxHeight: "240px",
      maskImage: "linear-gradient(to bottom, black 70%, transparent)",
    },
  },
});

/** Descriptions longer than this start folded */
const FOLD_AT = 600;

/**
 * A bot's description: long ones (up to 4096 characters) start folded so
 * one embed never fills the whole channel. A bar the bot wrote as text
 * (`▬▬▬🔘▬▬▬ 0:44 / 3:39`) is drawn as a real one; with a live bar on the
 * card (`hideBars`) it is left out.
 */
function LongDescription(props: {
  text: string;
  colour?: string;
  hideBars?: boolean;
}) {
  const [open, setOpen] = createSignal(false);
  const long = () => props.text.length > FOLD_AT;
  const parts = createMemo(() => splitDescription(props.text, props.hideBars));
  return (
    <div>
      <Description
        data-message-text
        data-folded={long() && !open() ? "" : undefined}
      >
        <For each={parts()}>
          {(part) =>
            part.kind === "bar" ? (
              <TextProgressBar bar={part.bar} colour={props.colour} />
            ) : (
              <Markdown content={part.text} />
            )
          }
        </For>
      </Description>
      <Show when={long()}>
        <MoreButton
          type="button"
          aria-expanded={open()}
          data-embed-more
          onClick={() => setOpen(!open())}
        >
          <Show when={open()} fallback={<Trans>Show more</Trans>}>
            <Trans>Show less</Trans>
          </Show>
        </MoreButton>
      </Show>
    </div>
  );
}

const MoreButton = styled("button", {
  base: {
    marginBlockStart: "4px",
    padding: 0,
    border: "none",
    background: "none",
    font: "inherit",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-link)",
    cursor: "pointer",
    "&:hover": { textDecoration: "underline" },
    _focusVisible: {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "2px",
      borderRadius: "4px",
    },
  },
});

/**
 * Text Embed
 */
export function TextEmbed(props: { embed: TextEmbedClass | WebsiteEmbed }) {
  const { t } = useLingui();
  const { openModal } = useModals();
  const instance = useInstance();

  /** Save data: how an uploaded thumbnail is shown (see `pictureShown`) */
  const thumbnailShown = (file: Parameters<typeof pictureShown>[2]) =>
    pictureShown(saveData(), smallPreviews(instance.mediaUrl), file);

  /** Text embed parts only bots and webhooks send */
  const rich = createMemo(() =>
    props.embed.type === "Text" ? (props.embed as TextEmbedClass) : undefined,
  );
  const rows = createMemo(() => fieldRows(rich()?.fields ?? []));
  /** The bot's live bar (proposal 0050): it moves by itself */
  const progress = createMemo(() => rich()?.progress);

  const colour = () => embedColour(props.embed.colour);

  /** A large picture sets the card's width */
  const large = () => {
    const site =
      props.embed.type === "Website"
        ? (props.embed as WebsiteEmbed)
        : undefined;
    return !!(
      rich()?.media ||
      rich()?.proxiedImageURL ||
      site?.video ||
      site?.image?.size === "Large"
    );
  };

  /** A website's own small picture */
  const sitePicture = () =>
    props.embed.type === "Website" &&
    (props.embed as WebsiteEmbed).image?.size === "Preview" &&
    !(props.embed as WebsiteEmbed).video;
  const small = () =>
    !!rich()?.thumbnail || !!rich()?.proxiedThumbnailURL || sitePicture();

  return (
    <Room>
      <Base
        style={colour() ? { "--embed-colour": colour() } : undefined}
        data-large={large() ? "" : undefined}
      >
        <Content gap="md" grow>
          <Head>
            <Content gap="md" grow>
              <Show when={rich()?.author}>
                {(author) => (
                  <Author>
                    {/* drawn only when there is an address to load (a refused
                  or unproxied one leaves no broken frame) */}
                    <Show when={rich()!.proxiedAuthorIconURL}>
                      <SmallIcon
                        loading="lazy"
                        draggable={false}
                        alt=""
                        src={rich()!.proxiedAuthorIconURL}
                        onError={(e) =>
                          (e.currentTarget.style.display = "none")
                        }
                      />
                    </Show>
                    <OverflowingText>
                      <RenderAnchor href={author().url}>
                        {author().name}
                      </RenderAnchor>
                    </OverflowingText>
                  </Author>
                )}
              </Show>

              <Show
                when={
                  props.embed.type === "Website" &&
                  (props.embed as WebsiteEmbed).siteName
                }
              >
                <InformationRow>
                  <Show when={props.embed.proxiedIconURL}>
                    <Favicon
                      loading="lazy"
                      draggable={false}
                      alt=""
                      src={props.embed.proxiedIconURL}
                      onError={(e) => (e.currentTarget.style.display = "none")}
                    />
                  </Show>
                  <OverflowingText>
                    <Text class="label" size="small">
                      {(props.embed as WebsiteEmbed).siteName}
                    </Text>
                  </OverflowingText>
                </InformationRow>
              </Show>

              <Show when={props.embed.title}>
                <InformationRow>
                  <Show
                    when={
                      props.embed.proxiedIconURL &&
                      props.embed.type !== "Website"
                    }
                  >
                    <Favicon
                      loading="lazy"
                      draggable={false}
                      alt=""
                      src={props.embed.proxiedIconURL}
                      onError={(e) => (e.currentTarget.style.display = "none")}
                    />
                  </Show>
                  <Title
                    dir="auto"
                    data-link={props.embed.url ? "" : undefined}
                  >
                    <RenderAnchor href={props.embed.url}>
                      <OverflowingText>
                        {/* bot titles may hold emojis, custom ones as :id: */}
                        <Switch fallback={props.embed.title}>
                          <Match when={props.embed.type === "Text"}>
                            {renderSimpleMarkdown(props.embed.title!)}
                          </Match>
                        </Switch>
                      </OverflowingText>
                    </RenderAnchor>
                  </Title>
                </InformationRow>
              </Show>

              <Show when={props.embed.description}>
                <Show
                  when={props.embed.type === "Text"}
                  fallback={
                    <Description dir="auto">
                      {props.embed.description}
                    </Description>
                  }
                >
                  <LongDescription
                    text={props.embed.description!}
                    colour={colour()}
                    hideBars={!!progress()}
                  />
                </Show>
              </Show>

              <Show when={progress()}>
                {(live) => (
                  <LiveProgressBar progress={live()} colour={colour()} />
                )}
              </Show>

              <For each={rows()}>
                {(row) => (
                  <FieldRow
                    style={{
                      "grid-template-columns": `repeat(${row.length}, ${row.length > 1 ? "minmax(min-content, 1fr)" : "minmax(0, 1fr)"})`,
                    }}
                  >
                    <For each={row}>
                      {(field) => (
                        <Field>
                          <FieldName
                            dir="auto"
                            data-long={
                              /\S{17}/.test(field.name) ? "" : undefined
                            }
                          >
                            {renderSimpleMarkdown(field.name)}
                          </FieldName>
                          <FieldValue>
                            <Description data-message-text>
                              <Markdown content={field.value} />
                            </Description>
                          </FieldValue>
                        </Field>
                      )}
                    </For>
                  </FieldRow>
                )}
              </For>
            </Content>
            <Show when={small()}>
              <Thumb>
                <Show when={rich()?.thumbnail}>
                  {(thumbnail) => (
                    <HeldMedia
                      held={thumbnailShown(thumbnail()) !== "full"}
                      kind="picture"
                      id={thumbnail().id}
                      size={thumbnail().size}
                      compact
                      frame={{ width: 48, height: 48 }}
                      preview={
                        thumbnailShown(thumbnail()) === "small"
                          ? smallPreviewUrl(thumbnail().previewUrl)
                          : undefined
                      }
                    >
                      <PreviewImage
                        src={thumbnail().createFileURL()}
                        alt=""
                        loading="lazy"
                        class={css({ cursor: "pointer" })}
                        onClick={() =>
                          openModal({ type: "image_viewer", file: thumbnail() })
                        }
                      />
                    </HeldMedia>
                  )}
                </Show>

                <Show when={rich()?.proxiedThumbnailURL}>
                  {(src) => (
                    <HeldMedia
                      held={holdsLinkMedia(saveData())}
                      kind="picture"
                      id={src()}
                      compact
                      frame={{ width: 48, height: 48 }}
                    >
                      <PreviewImage src={src()} alt="" loading="lazy" />
                    </HeldMedia>
                  )}
                </Show>

                <Show when={sitePicture()}>
                  <HeldMedia
                    held={holdsLinkMedia(saveData())}
                    kind="picture"
                    id={(props.embed as WebsiteEmbed).image!.url}
                    compact
                    frame={{ width: 48, height: 48 }}
                  >
                    <PreviewImage
                      src={(props.embed as WebsiteEmbed).image!.proxiedURL}
                      alt=""
                      loading="lazy"
                    />
                  </HeldMedia>
                </Show>
              </Thumb>
            </Show>
          </Head>

          <Show
            when={
              props.embed.type === "Text" &&
              (props.embed as TextEmbedClass).media
            }
          >
            <Attachment file={(props.embed as TextEmbedClass).media!} />
          </Show>

          <Show when={rich()?.proxiedImageURL}>
            {(src) => (
              <HeldMedia
                held={holdsLinkMedia(saveData())}
                kind="picture"
                id={src()}
                frame={{ width: 320, height: 120 }}
              >
                <EmbedImage src={src()} alt="" loading="lazy" />
              </HeldMedia>
            )}
          </Show>

          <Show when={props.embed.type === "Website"}>
            <Switch>
              <Match
                when={isPlayerEmbed(
                  (props.embed as WebsiteEmbed).specialContent?.type,
                )}
              >
                <SpecialEmbed embed={props.embed as WebsiteEmbed} />
              </Match>
              <Match when={(props.embed as WebsiteEmbed).video}>
                <SizedContent
                  width={(props.embed as WebsiteEmbed).video!.width}
                  height={(props.embed as WebsiteEmbed).video!.height}
                >
                  <MediaPlayer
                    kind="video"
                    contextMenu={() => (
                      <MessageContextMenu
                        file={(props.embed as WebsiteEmbed).video!}
                      />
                    )}
                    src={(props.embed as WebsiteEmbed).video!.proxiedURL}
                  />
                </SizedContent>
              </Match>
              <Match
                when={(props.embed as WebsiteEmbed).image?.size === "Large"}
              >
                <SizedContent
                  width={(props.embed as WebsiteEmbed).image!.width}
                  height={(props.embed as WebsiteEmbed).image!.height}
                >
                  {/* Save data: the words of a link preview show, its
                    picture waits for a tap */}
                  <HeldMedia
                    held={holdsLinkMedia(saveData())}
                    kind="picture"
                    id={(props.embed as WebsiteEmbed).image!.url}
                  >
                    <img
                      src={(props.embed as WebsiteEmbed).image!.proxiedURL}
                      alt={t`Image`}
                      loading="lazy"
                      class={css({ cursor: "pointer" })}
                      use:floating={{
                        contextMenu: () => (
                          <MessageContextMenu
                            file={(props.embed as WebsiteEmbed).image!}
                          />
                        ),
                      }}
                      onClick={() =>
                        openModal({
                          type: "image_viewer",
                          embed: (props.embed as WebsiteEmbed).image!,
                        })
                      }
                    />
                  </HeldMedia>
                </SizedContent>
              </Match>
            </Switch>
          </Show>

          <Show when={rich()?.footer || rich()?.timestamp}>
            <Footer>
              <Show when={rich()?.proxiedFooterIconURL}>
                <SmallIcon
                  loading="lazy"
                  draggable={false}
                  alt=""
                  src={rich()!.proxiedFooterIconURL}
                  onError={(e) => (e.currentTarget.style.display = "none")}
                />
              </Show>
              <span dir="auto">
                {rich()?.footer?.text}
                <Show when={rich()?.footer?.text && rich()?.timestamp}>
                  {" • "}
                </Show>
                <Show when={rich()?.timestamp}>
                  <Time format="calendar" value={rich()!.timestamp!} />
                </Show>
              </span>
            </Footer>
          </Show>
        </Content>
      </Base>
    </Room>
  );
}
