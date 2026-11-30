import { Match, Show, Switch, createSignal, onMount } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { File } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { saveData } from "@revolt/common/lib/saveData";
import { Button, CircularProgress } from "@revolt/ui/components/design";
import { Row } from "@revolt/ui/components/layout";
import { humanFileSize } from "@revolt/ui/components/utils";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import {
  AUTO_LOAD_MAX_BYTES,
  PREVIEW_LINES,
  TextPreview,
  decodeText,
  isWebPageAnswer,
  previewText,
  textFileUrl,
} from "./textPreview";

interface Props {
  /**
   * Relevant file
   */
  file: File;
}

/** Height of one line of the preview */
const LINE_HEIGHT = 18;

/**
 * Text file container
 */
const Container = styled("pre", {
  base: {
    display: "flex",
    flexDirection: "column",
    margin: 0,
    padding: "8px 10px",
    borderRadius: "6px",
    background: "var(--z-bg-app)",
    color: "var(--z-fg-secondary)",
    fontSize: "13px",
    lineHeight: `${LINE_HEIGHT}px`,
    whiteSpace: "pre-wrap",
    overflow: "hidden",
    // the first lines; unfolded, the text scrolls inside a taller box
    maxHeight: `${PREVIEW_LINES * LINE_HEIGHT + 16}px`,

    "& code": {
      // the code font for Latin letters and digits; Arabic letters, which
      // it lacks, in the app's Arabic font (not a stretched fixed-width one)
      fontFamily:
        'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "IBM Plex Sans Arabic", "Noto Sans Arabic", "Liberation Mono", "Courier New", monospace',
      overflowWrap: "anywhere",
      // each line reads in the direction of its first letter (Arabic right
      // to left, code and English left to right)
      unicodeBidi: "plaintext",
      textAlign: "start",
    },
  },
  variants: {
    open: {
      true: {
        maxHeight: "480px",
        overflow: "auto",
      },
    },
  },
});

/** Below the text: unfold, how long it is */
const Footer = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-muted)",
  },
});

const Toggle = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "2px",
    padding: "2px 6px",
    marginInlineStart: "-6px",
    border: "none",
    borderRadius: "6px",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    font: "inherit",
    fontWeight: 600,
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-bg-raised)", color: "var(--z-fg-primary)" },
    _focusVisible: {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "1px",
    },
  },
});

/**
 * Render contents of a text file: the first lines, unfolded on a tap, as a
 * long message sent as `message.txt` is shown on Discord
 */
export function TextFile(props: Props) {
  const { t } = useLingui();
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [preview, setPreview] = createSignal<TextPreview>();
  const [open, setOpen] = createSignal(false);

  /**
   * Load the file data
   */
  async function load() {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(
        textFileUrl(props.file.originalUrl, props.file.filename),
      );
      if (!res.ok) throw new Error(String(res.status));
      if (isWebPageAnswer(res.headers.get("content-type"), props.file.filename))
        throw new Error("not the file");
      setPreview(previewText(decodeText(await res.arrayBuffer())));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  /** "12 lines" under the text */
  function lineCount(count: number) {
    return plural(count, { one: "# line", other: "# lines" });
  }

  const loadsByItself = () =>
    !saveData() && !!props.file.size && props.file.size <= AUTO_LOAD_MAX_BYTES;

  onMount(() => {
    if (loadsByItself()) void load();
  });

  return (
    <>
      <Container open={open()} data-text-preview>
        <Switch fallback={<CircularProgress />}>
          <Match when={preview()}>
            {(text) => (
              <code dir="auto">{open() ? text().full : text().head}</code>
            )}
          </Match>
          <Match when={failed()}>
            <Row align justify grow>
              <Button variant="text" onPress={load}>
                <Trans>Could not load the file. Try again</Trans>
              </Button>
            </Row>
          </Match>
          <Match when={!loading()}>
            <Row align justify grow>
              <Button variant="filled" onPress={load}>
                <Trans>Load file ({humanFileSize(props.file.size ?? 0)})</Trans>
              </Button>
            </Row>
          </Match>
        </Switch>
      </Container>
      <Show when={preview()}>
        {(text) => (
          <Footer>
            <Show when={text().foldable}>
              <Toggle
                type="button"
                aria-expanded={open()}
                onClick={() => setOpen((value) => !value)}
                data-text-preview-toggle
              >
                <Symbol size={16}>
                  {open() ? "expand_less" : "expand_more"}
                </Symbol>
                {open() ? t`Collapse` : t`Expand`}
              </Toggle>
            </Show>
            <span>{lineCount(text().lines)}</span>
            <Show when={open() && text().cut}>
              <span>
                <Trans>Download the file to read all of it.</Trans>
              </span>
            </Show>
          </Footer>
        )}
      </Show>
    </>
  );
}
