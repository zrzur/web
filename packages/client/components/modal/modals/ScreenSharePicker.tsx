import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import {
  ScreenShareContent,
  ScreenShareQualityName,
} from "@revolt/state/stores/Voice";
import { Dialog, DialogProps, Toggle } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { devicePlatform } from "@revolt/keybinds/active";

import { Modals } from "../types";

import { offeredQuality } from "./ScreenShareSettings";
import {
  type PickerSource,
  type SourceKind,
  firstChoice,
  moveChoice,
  sourceKind,
  sourcesOf,
} from "./screenSharePickerList";

/**
 * Desktop app: choose what to share. Screens and windows are two tabs of
 * previews; one is always chosen, so "Start sharing" works at once. Below,
 * in one panel: quality, what the picture is tuned for, and sound.
 *
 * Colour is kept for what is chosen (a ring, a tick, a tint) and the main
 * button; everything else stays in the dialog's own greys (owner, 2026-12-06:
 * the filled pink choices looked loud and cheap).
 */
export function ScreenSharePickerModal(
  props: DialogProps & Modals & { type: "screen_share_picker" },
) {
  const { voice } = useState();
  const { t } = useLingui();

  const sources = () => props.sources as PickerSource[];
  const [chosen, setChosen] = createSignal(firstChoice(sources()));
  const [tab, setTab] = createSignal<SourceKind>(
    sourceKind(sources().find((source) => source.idx === chosen())),
  );
  const shown = createMemo(() => sourcesOf(sources(), tab()));
  /** Previews and icons that failed to load fall back to a symbol */
  const [broken, setBroken] = createSignal<ReadonlySet<string>>(new Set());
  const failed = (url: string) => setBroken((set) => new Set(set).add(url));
  const usable = (url: string | undefined) =>
    url && !broken().has(url) ? url : undefined;

  const [quality, setQuality] = createSignal<ScreenShareQualityName>(
    offeredQuality(props.qualities, voice.screenShareQuality),
  );
  const [content, setContent] = createSignal<ScreenShareContent>(
    voice.screenShareContent,
  );
  const [audio, setAudio] = createSignal(!!voice.screenShareAudio);
  // the desktop app can send what the computer plays only on Windows (the
  // system's loopback): on a Mac or Linux the box promised sound that never
  // came
  const soundOffered = devicePlatform() === "windows";

  const label = (source: PickerSource) =>
    sourceKind(source) === "screen"
      ? (source.screenCount ?? 1) > 1
        ? t`Screen ${source.screenNumber ?? 1}`
        : t`Entire screen`
      : source.name || t`Untitled window`;

  let started = false;
  function start() {
    if (started || chosen() < 0) return;
    started = true;
    props.callback(chosen(), quality(), soundOffered && audio(), content());
    props.onClose();
  }

  function openTab(kind: SourceKind) {
    setTab(kind);
    // a choice is always visible: the first one of the tab
    const list = sourcesOf(sources(), kind);
    if (list.length && !list.some((source) => source.idx === chosen()))
      setChosen(list[0].idx);
  }

  let grid: HTMLDivElement | undefined;
  function onGridKey(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      return start();
    }
    const columns = grid
      ? getComputedStyle(grid).gridTemplateColumns.split(" ").length
      : 1;
    const rtl = !!grid && getComputedStyle(grid).direction === "rtl";
    const next = moveChoice(shown(), chosen(), event.key, columns, rtl);
    if (next === undefined) return;
    event.preventDefault();
    setChosen(next);
    grid
      ?.querySelector<HTMLElement>(`[data-source="${next}"]`)
      ?.focus({ preventScroll: false });
  }

  const tabs: {
    kind: SourceKind;
    name: () => string;
    icon: "monitor" | "squares-four";
  }[] = [
    { kind: "screen", name: () => t`Screens`, icon: "monitor" },
    { kind: "window", name: () => t`Windows`, icon: "squares-four" },
  ];

  /** "1080p · 60 FPS": the size reads first, the frame rate under it */
  const qualityParts = (fullName: string) => {
    const [size, rate] = fullName.split(" · ");
    return { size, rate };
  };

  const contents: {
    value: ScreenShareContent;
    name: () => string;
    icon: "text-aa" | "game-controller";
  }[] = [
    { value: "detail", name: () => t`Text and slides`, icon: "text-aa" },
    {
      value: "motion",
      name: () => t`Video and games`,
      icon: "game-controller",
    },
  ];

  return (
    <Dialog
      tone="settings"
      width={760}
      show={props.show}
      onClose={() => {
        if (!started) props.onCancel();
        props.onClose();
      }}
      title={t`Share your screen`}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Start sharing</Trans>,
          isDisabled: chosen() < 0,
          onClick: () => {
            start();
            return false;
          },
        },
      ]}
    >
      <Layout data-dialog-fill>
        <Tabs role="tablist" aria-label={t`What to share`}>
          <For each={tabs}>
            {(item) => (
              <Tab
                type="button"
                role="tab"
                aria-selected={tab() === item.kind}
                data-testid={`share-tab-${item.kind}`}
                onClick={() => openTab(item.kind)}
              >
                <Icon name={item.icon} size={18} />
                <span>{item.name()}</span>
                <Count>{sourcesOf(sources(), item.kind).length}</Count>
              </Tab>
            )}
          </For>
        </Tabs>

        <Show
          when={shown().length}
          fallback={
            <Empty>
              <EmptyIcon>
                <Icon
                  name={tab() === "screen" ? "monitor" : "squares-four"}
                  size={24}
                />
              </EmptyIcon>
              <span>
                {tab() === "screen"
                  ? t`No screen can be shared right now.`
                  : t`No open window can be shared right now. Open the app you want to show, then try again.`}
              </span>
            </Empty>
          }
        >
          <Grid
            ref={grid}
            role="radiogroup"
            aria-label={tab() === "screen" ? t`Screens` : t`Windows`}
            data-few={shown().length <= 2 || undefined}
            onKeyDown={onGridKey}
          >
            <For each={shown()}>
              {(source) => (
                <Card
                  type="button"
                  role="radio"
                  aria-checked={chosen() === source.idx}
                  tabIndex={chosen() === source.idx ? 0 : -1}
                  data-source={source.idx}
                  data-testid="share-source"
                  onClick={() => setChosen(source.idx)}
                  onDblClick={() => {
                    setChosen(source.idx);
                    start();
                  }}
                >
                  <Preview>
                    <Show
                      when={usable(source.thumbnail)}
                      fallback={
                        <Show
                          when={usable(source.image)}
                          fallback={
                            <Icon
                              name={
                                sourceKind(source) === "screen"
                                  ? "monitor"
                                  : "squares-four"
                              }
                              size={32}
                            />
                          }
                        >
                          {(url) => (
                            <BigIcon
                              src={url()}
                              alt=""
                              draggable={false}
                              onError={() => failed(url())}
                            />
                          )}
                        </Show>
                      }
                    >
                      {(url) => (
                        <Shot
                          src={url()}
                          alt=""
                          draggable={false}
                          onError={() => failed(url())}
                        />
                      )}
                    </Show>
                    <Tick aria-hidden="true">
                      <Icon name="check" size={14} />
                    </Tick>
                  </Preview>
                  <Caption>
                    <Show
                      when={
                        sourceKind(source) === "window" && usable(source.image)
                      }
                      fallback={
                        <Icon
                          name={
                            sourceKind(source) === "screen"
                              ? "monitor"
                              : "squares-four"
                          }
                          size={16}
                        />
                      }
                    >
                      {(url) => (
                        <SmallIcon
                          src={url() as string}
                          alt=""
                          draggable={false}
                          onError={() => failed(url() as string)}
                        />
                      )}
                    </Show>
                    <Name dir="auto">{label(source)}</Name>
                  </Caption>
                </Card>
              )}
            </For>
            <Show when={tab() === "window"}>
              <Hint>
                <Trans>A minimised window is not listed. Open it first.</Trans>
              </Hint>
            </Show>
          </Grid>
        </Show>

        <Panel>
          <Settings>
            <Setting>
              <SettingLabel id="share-quality-label">
                <Trans>Quality</Trans>
              </SettingLabel>
              <Show
                when={props.qualities.length > 1}
                fallback={
                  <Fixed>
                    <Icon name="monitor" size={16} />
                    <span dir="ltr">{props.qualities[0]?.fullName}</span>
                  </Fixed>
                }
              >
                <Choices
                  role="radiogroup"
                  aria-labelledby="share-quality-label"
                  data-testid="quality-select"
                >
                  <For each={props.qualities}>
                    {(item) => (
                      <Choice
                        type="button"
                        role="radio"
                        aria-checked={quality() === item.name}
                        aria-label={item.fullName}
                        onClick={() =>
                          setQuality(item.name as ScreenShareQualityName)
                        }
                      >
                        {/* numbers and units read left to right, also in
                            Arabic ("30 FPS", not "FPS 30") */}
                        <strong dir="ltr">
                          {qualityParts(item.fullName).size}
                        </strong>
                        <Show when={qualityParts(item.fullName).rate}>
                          <small dir="ltr">
                            {qualityParts(item.fullName).rate}
                          </small>
                        </Show>
                      </Choice>
                    )}
                  </For>
                </Choices>
              </Show>
            </Setting>

            <Setting>
              <SettingLabel id="share-content-label">
                <Trans>Optimise for</Trans>
              </SettingLabel>
              <Choices
                role="radiogroup"
                aria-labelledby="share-content-label"
                data-testid="content-choice"
              >
                <For each={contents}>
                  {(item) => (
                    <Choice
                      type="button"
                      role="radio"
                      data-wide
                      aria-checked={content() === item.value}
                      onClick={() => setContent(item.value)}
                    >
                      <Icon name={item.icon} size={18} />
                      <span>{item.name()}</span>
                    </Choice>
                  )}
                </For>
              </Choices>
            </Setting>
          </Settings>

          <Show when={soundOffered}>
            <Sound>
              <SoundIcon>
                <Icon name="speaker-high" size={18} />
              </SoundIcon>
              <SoundText>
                <span id="share-audio-label">
                  <Trans>Share audio</Trans>
                </span>
                <small id="share-audio-note">
                  <Trans>Others hear what plays on your computer.</Trans>
                </small>
              </SoundText>
              <Toggle
                checked={audio()}
                onChange={setAudio}
                aria-labelledby="share-audio-label"
                aria-describedby="share-audio-note"
              />
            </Sound>
          </Show>
        </Panel>
      </Layout>
    </Dialog>
  );
}

/** A colour of the accent, mixed into the dialog's surface */
const tint = (percent: number) =>
  `color-mix(in srgb, var(--z-accent) ${percent}%, transparent)`;

const Layout = styled("div", {
  base: {
    // the dialog follows the window's height; only the previews scroll
    flex: "1 1 auto",
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    "& > *": { flexShrink: 0 },
  },
});

const Tabs = styled("div", {
  base: {
    display: "flex",
    gap: "24px",
    borderBlockEnd: "1px solid var(--z-border-subtle)",
  },
});

const Tab = styled("button", {
  base: {
    position: "relative",
    minHeight: "40px",
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    paddingInline: "2px",
    border: 0,
    background: "transparent",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "currentColor",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    transition: "color 120ms ease",
    _motionReduce: { transition: "none" },
    // the line under the open tab sits on the row's own line
    "&::after": {
      content: '""',
      position: "absolute",
      insetInline: 0,
      bottom: "-1px",
      height: "2px",
      borderRadius: "2px 2px 0 0",
      background: "transparent",
    },
    "&:hover": { color: "var(--z-fg-secondary)" },
    "&[aria-selected='true']": {
      color: "var(--z-fg-primary)",
      "&::after": { background: "var(--z-accent)" },
    },
    "&:focus-visible": {
      outline: "none",
      boxShadow: "var(--z-focus-ring)",
      borderRadius: "6px",
    },
    "@media (max-width: 600px)": { minHeight: "44px" },
  },
});

const Count = styled("span", {
  base: {
    minWidth: "20px",
    paddingInline: "6px",
    borderRadius: "999px",
    background: "var(--z-hover)",
    color: "var(--z-fg-muted)",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: "18px",
    textAlign: "center",
    fontVariantNumeric: "tabular-nums",
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
    gap: "8px",
    // room for the rings round the previews
    alignContent: "start",
    padding: "4px",
    margin: "-4px",
    // one height for both tabs, so the window does not jump on a switch;
    // it gives way on a short window
    height: "min(42vh, 356px)",
    minHeight: "150px",
    flexShrink: "1 !important",
    overflowY: "auto",
    overscrollBehavior: "contain",
    // one or two screens: big previews, as there is room
    "&[data-few]": {
      gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
    },
    "@media (max-width: 600px)": {
      gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
    },
  },
});

const Tick = styled("span", {
  base: {
    position: "absolute",
    top: "8px",
    insetInlineEnd: "8px",
    width: "22px",
    height: "22px",
    display: "grid",
    placeItems: "center",
    borderRadius: "50%",
    background: "var(--z-accent-fill, var(--z-accent))",
    color: "var(--z-on-accent, #fff)",
    "--z-icon-color": "currentColor",
    boxShadow: "0 0 0 2px var(--z-dialog-bg, var(--z-bg-raised))",
    opacity: 0,
    transform: "scale(0.6)",
    transition: "opacity 120ms ease, transform 120ms ease",
    _motionReduce: { transition: "none" },
  },
});

const Preview = styled("span", {
  base: {
    position: "relative",
    aspectRatio: "16 / 9",
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: "8px",
    background: "var(--z-bg-app)",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "currentColor",
    // the picture's own edge, so a dark window still has a shape
    boxShadow: "inset 0 0 0 1px var(--z-border-subtle)",
    transition: "box-shadow 120ms ease",
    _motionReduce: { transition: "none" },
  },
});

const Card = styled("button", {
  base: {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "6px",
    border: 0,
    borderRadius: "12px",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    transition: "background-color 120ms ease, color 120ms ease",
    _motionReduce: { transition: "none" },
    "&:hover": {
      background: "var(--z-hover)",
      color: "var(--z-fg-primary)",
    },
    // chosen: a ring round the picture and the tick in its corner
    "&[aria-checked='true']": { color: "var(--z-fg-primary)" },
    "&[aria-checked='true'] > span:first-child": {
      boxShadow: "0 0 0 2px var(--z-accent)",
    },
    "&[aria-checked='true'] > span:first-child > span:last-child": {
      opacity: 1,
      transform: "none",
    },
    "&:focus-visible": {
      outline: "none",
      boxShadow: "var(--z-focus-ring)",
    },
  },
});

const Shot = styled("img", {
  base: {
    width: "100%",
    height: "100%",
    objectFit: "contain",
  },
});

const BigIcon = styled("img", {
  base: {
    width: "48px",
    height: "48px",
    objectFit: "contain",
  },
});

const Caption = styled("span", {
  base: {
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    paddingInline: "2px",
    fontSize: "13px",
    fontWeight: 600,
    lineHeight: "20px",
  },
});

const SmallIcon = styled("img", {
  base: {
    flex: "0 0 auto",
    width: "16px",
    height: "16px",
    objectFit: "contain",
  },
});

const Name = styled("span", {
  base: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Empty = styled("div", {
  base: {
    // the previews' height, so the window keeps its size
    height: "min(42vh, 356px)",
    minHeight: "150px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    padding: "24px",
    borderRadius: "12px",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-muted)",
    fontSize: "14px",
    lineHeight: "20px",
    textAlign: "center",
    textWrap: "balance",
  },
});

const EmptyIcon = styled("span", {
  base: {
    width: "48px",
    height: "48px",
    display: "grid",
    placeItems: "center",
    borderRadius: "50%",
    background: "var(--z-hover)",
    "--z-icon-color": "var(--z-fg-muted)",
  },
});

const Hint = styled("small", {
  base: {
    gridColumn: "1 / -1",
    paddingInline: "8px",
    paddingBlock: "4px 2px",
    color: "var(--z-fg-muted)",
    fontSize: "13px",
    lineHeight: "18px",
  },
});

/** Quality, what it is tuned for and sound: one quiet box */
const Panel = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    borderRadius: "var(--z-box-radius, 12px)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
  },
});

const Settings = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
    gap: "16px",
    padding: "14px 16px",
    "@media (max-width: 600px)": { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

const Setting = styled("div", {
  base: {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
});

const SettingLabel = styled("span", {
  base: {
    color: "var(--z-fg-muted)",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: "16px",
  },
});

const Choices = styled("div", {
  base: {
    display: "flex",
    gap: "6px",
  },
});

const Choice = styled("button", {
  base: {
    flex: "1 1 0",
    minWidth: 0,
    minHeight: "44px",
    display: "inline-flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "0",
    paddingInline: "8px",
    paddingBlock: "4px",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "10px",
    background: "var(--z-bg-input, transparent)",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-fg-muted)",
    font: "inherit",
    cursor: "pointer",
    transition:
      "background-color 120ms ease, border-color 120ms ease, color 120ms ease",
    _motionReduce: { transition: "none" },
    "& strong": { fontSize: "14px", fontWeight: 700, lineHeight: "18px" },
    "& small": {
      fontSize: "11px",
      fontWeight: 600,
      lineHeight: "14px",
      color: "var(--z-fg-muted)",
    },
    "& > span": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "13px",
      fontWeight: 600,
    },
    // icon and words on one line
    "&[data-wide]": { flexDirection: "row", gap: "8px" },
    "&:hover": {
      borderColor: "var(--z-border-strong)",
      color: "var(--z-fg-primary)",
    },
    "&[aria-checked='true']": {
      borderColor: tint(70),
      background: tint(14),
      color: "var(--z-fg-primary)",
      "--z-icon-color": "var(--z-accent-text, var(--z-accent))",
      "& small": { color: "var(--z-fg-secondary)" },
    },
    "&:focus-visible": {
      outline: "none",
      boxShadow: "var(--z-focus-ring)",
    },
  },
});

const Fixed = styled("span", {
  base: {
    minHeight: "44px",
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-fg-muted)",
    fontSize: "14px",
    fontWeight: 600,
  },
});

const Sound = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px 16px",
    borderBlockStart: "1px solid var(--z-border-subtle)",
  },
});

const SoundIcon = styled("span", {
  base: {
    flex: "0 0 auto",
    width: "36px",
    height: "36px",
    display: "grid",
    placeItems: "center",
    borderRadius: "10px",
    background: "var(--z-hover)",
    "--z-icon-color": "var(--z-fg-secondary)",
  },
});

const SoundText = styled("span", {
  base: {
    flex: "1 1 auto",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    "& > span": {
      color: "var(--z-fg-primary)",
      fontSize: "14px",
      fontWeight: 600,
      lineHeight: "20px",
    },
    "& > small": {
      color: "var(--z-fg-muted)",
      fontSize: "13px",
      lineHeight: "18px",
    },
  },
});
