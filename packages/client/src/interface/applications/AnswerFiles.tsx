import { For, Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { API, File as StoatFile } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

/**
 * The files sent as the answer to a file question: pictures as a row of
 * tiles that open in the picture viewer, every other file as a line with its
 * kind, name and size that opens it in a new tab.
 */
export function AnswerFiles(props: { files: API.File[] }) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const { openModal } = useModals();

  const isPicture = (file: API.File) =>
    file.metadata?.type === "Image" || file.content_type.startsWith("image/");
  const pictures = () => props.files.filter(isPicture);
  const others = () => props.files.filter((file) => !isPicture(file));
  const stoat = (file: API.File) => new StoatFile(client(), file);
  const url = (file: API.File) => stoat(file).createFileURL() ?? "";
  const size = (bytes: number) =>
    new Intl.NumberFormat(i18n().locale, {
      style: "unit",
      unit: bytes >= 1024 * 1024 ? "megabyte" : "kilobyte",
      unitDisplay: "short",
      maximumFractionDigits: 1,
    }).format(
      bytes >= 1024 * 1024 ? bytes / (1024 * 1024) : Math.max(1, bytes / 1024),
    );
  const icon = (file: API.File): IconName => {
    if (file.content_type.startsWith("video/")) return "video-camera";
    if (file.content_type.startsWith("audio/")) return "music-note";
    if (file.content_type === "application/pdf") return "file-text";
    return "file";
  };

  return (
    <Files data-testid="answer-files">
      <Show when={pictures().length}>
        <Pictures>
          <For each={pictures()}>
            {(file) => (
              <Picture
                type="button"
                title={file.filename}
                aria-label={t`Open ${file.filename}`}
                onClick={() =>
                  openModal({ type: "image_viewer", file: stoat(file) })
                }
              >
                <img src={url(file)} alt={file.filename} loading="lazy" />
              </Picture>
            )}
          </For>
        </Pictures>
      </Show>
      <For each={others()}>
        {(file) => (
          <FileLine href={url(file)} target="_blank" rel="noreferrer">
            <FileIcon>
              <Icon name={icon(file)} size={18} />
            </FileIcon>
            <span>
              <strong dir="auto">{file.filename}</strong>
              <small>{size(file.size)}</small>
            </span>
            <Icon name="arrow-square-out" size={16} />
          </FileLine>
        )}
      </For>
    </Files>
  );
}

const Files = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Pictures = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "8px" },
});

const Picture = styled("button", {
  base: {
    width: "120px",
    height: "90px",
    padding: 0,
    overflow: "hidden",
    borderRadius: "10px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-input)",
    cursor: "zoom-in",
    "& img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      display: "block",
      transition: "transform 160ms ease",
    },
    "&:hover img": { transform: "scale(1.04)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    _motionReduce: { "& img": { transition: "none" } },
  },
});

const FileLine = styled("a", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    maxWidth: "420px",
    padding: "8px 12px 8px 8px",
    borderRadius: "10px",
    border: "1px solid var(--z-border-subtle)",
    background: "color-mix(in srgb, var(--z-fg-primary) 3%, transparent)",
    color: "var(--z-fg-primary)",
    textDecoration: "none",
    "--z-icon-color": "var(--z-fg-secondary)",
    "& > span": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
    },
    "& strong": {
      fontSize: "14px",
      fontWeight: 600,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& small": { fontSize: "12px", color: "var(--z-fg-secondary)" },
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const FileIcon = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: "36px",
    height: "36px",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
    "--z-icon-color": "var(--z-accent)",
  },
});
