import { For, Show, createResource, createSignal, onCleanup } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { API, File as StoatFile } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

/**
 * The files sent as the answer to a file question: pictures as a row of
 * tiles that open larger in place, every other file as a line with its
 * kind, name and size that downloads it.
 *
 * The server gives these files only to the applicant and the reviewers, on
 * a request that carries the session, so a plain link cannot load them:
 * each is fetched with it and shown from memory. Nothing an applicant sent
 * is ever opened as a page of the app (a file opened from memory would run
 * on the app's own address): pictures only ever sit in an `<img>`, and every
 * other file is saved, never opened.
 */

/** Pictures an `<img>` shows as they are (no SVG: it is saved instead) */
const PICTURE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
];
export function AnswerFiles(props: { files: API.File[] }) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const [open, setOpen] = createSignal<{ name: string; src: string }>();

  const isPicture = (file: API.File) =>
    PICTURE_TYPES.includes(file.content_type.toLowerCase());
  const pictures = () => props.files.filter(isPicture);
  const others = () => props.files.filter((file) => !isPicture(file));
  const stoat = (file: API.File) => new StoatFile(client(), file);
  const url = (file: API.File) => stoat(file).createFileURL() ?? "";
  /** The file's bytes, asked for with the session */
  async function bytesOf(file: API.File, type: string) {
    const [name, value] = client().authenticationHeader;
    const answer = await fetch(url(file), {
      headers: { [name]: value },
      credentials: "omit",
    });
    if (!answer.ok) throw new Error(`file ${answer.status}`);
    return new Blob([await answer.blob()], { type });
  }
  async function save(file: API.File) {
    // never shown by the browser: saved under its own name
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      await bytesOf(file, "application/octet-stream"),
    );
    link.download = file.filename;
    link.rel = "noopener";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }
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
              <PrivatePicture
                file={file}
                load={() => bytesOf(file, file.content_type.toLowerCase())}
                label={t`Open ${file.filename}`}
                onOpen={(src) => setOpen({ name: file.filename, src })}
              />
            )}
          </For>
        </Pictures>
      </Show>
      <For each={others()}>
        {(file) => (
          <FileLine
            type="button"
            title={t`Save ${file.filename}`}
            onClick={() => void save(file).catch(() => undefined)}
          >
            <FileIcon>
              <Icon name={icon(file)} size={18} />
            </FileIcon>
            <span>
              <strong dir="auto">{file.filename}</strong>
              <small>{size(file.size)}</small>
            </span>
            <Icon name="download-simple" size={16} />
          </FileLine>
        )}
      </For>
      <Show when={open()}>
        {(picture) => (
          <Large
            role="dialog"
            aria-modal="true"
            aria-label={picture().name}
            data-testid="answer-picture-large"
            onClick={() => setOpen(undefined)}
            onKeyDown={(event) => event.key === "Escape" && setOpen(undefined)}
            tabIndex={-1}
            ref={(element) => queueMicrotask(() => element.focus())}
          >
            <img src={picture().src} alt={picture().name} />
          </Large>
        )}
      </Show>
    </Files>
  );
}

/** One picture, fetched with the session and shown from memory */
function PrivatePicture(props: {
  file: API.File;
  load: () => Promise<Blob>;
  label: string;
  onOpen: (src: string) => void;
}) {
  const [src] = createResource(async () => {
    const address = URL.createObjectURL(await props.load());
    onCleanup(() => URL.revokeObjectURL(address));
    return address;
  });
  return (
    <Picture
      type="button"
      title={props.file.filename}
      aria-label={props.label}
      data-testid="answer-picture"
      disabled={!src()}
      onClick={() => src() && props.onOpen(src()!)}
    >
      <Show when={src()}>
        <img src={src()} alt={props.file.filename} />
      </Show>
    </Picture>
  );
}

/** A picture larger, over the page; any click or Escape closes it */
const Large = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 1000,
    display: "grid",
    placeItems: "center",
    padding: "32px",
    background: "rgb(0 0 0 / 0.8)",
    cursor: "zoom-out",
    outline: "none",
    "& img": {
      maxWidth: "100%",
      maxHeight: "100%",
      borderRadius: "12px",
      boxShadow: "0 20px 60px rgb(0 0 0 / 0.5)",
    },
  },
});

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

const FileLine = styled("button", {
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
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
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
