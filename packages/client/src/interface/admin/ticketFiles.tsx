import { type JSX, For, Show, createSignal, onCleanup } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { type SectionProps, fileUrl } from "./kit";
import type { TicketAttachment } from "./staffApi";

/*
 * Files in tickets (owner, 2026-12-03): pictures and files go both ways.
 * Pictures show in the conversation and open full size; other files are
 * downloaded, never opened in the panel. Links in a message can be
 * clicked; nothing in a message is read as markup.
 */

/** At most this many files on one answer */
export const MAX_FILES = 5;
/** And each at most this large */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** "1.2 MB" */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const LINK = /\bhttps?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)\]}]/gi;

/** A message's text with its web links clickable; everything else stays text */
export function MessageText(props: { text: string }) {
  const parts = () => {
    const out: (string | { href: string })[] = [];
    let at = 0;
    for (const match of props.text.matchAll(LINK)) {
      if (match.index! > at) out.push(props.text.slice(at, match.index));
      out.push({ href: match[0] });
      at = match.index! + match[0].length;
    }
    if (at < props.text.length) out.push(props.text.slice(at));
    return out;
  };
  return (
    <p dir="auto">
      <For each={parts()}>
        {(part) =>
          typeof part === "string" ? (
            part
          ) : (
            <a
              href={part.href}
              target="_blank"
              rel="noopener noreferrer nofollow"
            >
              {part.href}
            </a>
          )
        }
      </For>
    </p>
  );
}

const isPicture = (a: TicketAttachment) =>
  /^image\/(png|jpe?g|gif|webp)$/i.test(a.content_type);

/** The files of one message: pictures as pictures, the rest as downloads */
export function MessageFiles(
  props: SectionProps & { attachments: TicketAttachment[] },
) {
  const { t } = useLingui();
  const [big, setBig] = createSignal<string>();
  const url = (a: TicketAttachment) => fileUrl(props, "attachments", a.id);
  return (
    <Show when={props.attachments.length}>
      <Files>
        <For each={props.attachments.filter(isPicture)}>
          {(a) => (
            <button
              type="button"
              class="pic"
              data-testid="admin-ticket-picture"
              title={a.filename}
              onClick={() => setBig(url(a))}
            >
              <img src={url(a)} alt={a.filename} loading="lazy" />
            </button>
          )}
        </For>
        <For each={props.attachments.filter((a) => !isPicture(a))}>
          {(a) => (
            <a
              class="file"
              data-testid="admin-ticket-file"
              href={
                url(a)
                  ? `${url(a)}/${encodeURIComponent(a.filename)}`
                  : undefined
              }
              download={a.filename}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon name="file" size={18} />
              <span>
                <bdi>{a.filename}</bdi>
                <small>{fileSize(a.size)}</small>
              </span>
              <Icon name="download-simple" size={16} />
            </a>
          )}
        </For>
      </Files>
      <Show when={big()}>
        {(src) => (
          <Lightbox
            role="dialog"
            aria-label={t`Picture`}
            onClick={() => setBig(undefined)}
            onKeyDown={(e) => e.key === "Escape" && setBig(undefined)}
          >
            <img src={src()} alt="" />
            <button
              type="button"
              aria-label={t`Close`}
              // focus here so Escape reaches the picture's keydown
              ref={(el) => queueMicrotask(() => el.focus())}
              onClick={() => setBig(undefined)}
            >
              <Icon name="x" size={20} />
            </button>
          </Lightbox>
        )}
      </Show>
    </Show>
  );
}

/**
 * The files waiting to go with an answer: a paperclip button, and files
 * dropped or pasted on the composer. They are uploaded only after the
 * change is confirmed.
 */
export function useFilePick() {
  const { t } = useLingui();
  const [files, setFiles] = createSignal<File[]>([]);
  const [problem, setProblem] = createSignal<string>();
  const add = (list: FileList | File[] | null | undefined) => {
    if (!list) return;
    setProblem(undefined);
    const next = [...files()];
    for (const file of Array.from(list)) {
      if (next.length >= MAX_FILES) {
        setProblem(t`At most ${MAX_FILES} files on one answer.`);
        break;
      }
      if (file.size > MAX_FILE_BYTES) {
        setProblem(t`${file.name} is too large (20 MB at most).`);
        continue;
      }
      next.push(file);
    }
    setFiles(next);
  };
  const clear = () => {
    setFiles([]);
    setProblem(undefined);
  };
  let input!: HTMLInputElement;

  /** Drop and paste on the area around the text field */
  const zone = {
    onDragOver: (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    },
    onDrop: (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault();
      add(e.dataTransfer.files);
    },
    onPaste: (e: ClipboardEvent) => {
      if (e.clipboardData?.files.length) {
        e.preventDefault();
        add(e.clipboardData.files);
      }
    },
  };

  function Button() {
    return (
      <>
        <button
          type="button"
          class="attach"
          data-testid="admin-ticket-attach"
          title={t`Add pictures or files`}
          aria-label={t`Add pictures or files`}
          onClick={() => input.click()}
        >
          <Icon name="paperclip" size={18} />
        </button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          data-testid="admin-ticket-file-input"
          onChange={(e) => {
            add(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
      </>
    );
  }

  function Chosen(): JSX.Element {
    return (
      <Show when={files().length || problem()}>
        <Pending>
          <For each={files()}>
            {(file, i) => (
              <Chip
                file={file}
                onRemove={() => setFiles(files().filter((_, j) => j !== i()))}
              />
            )}
          </For>
          <Show when={problem()}>
            <small class="bad" role="alert">
              {problem()}
            </small>
          </Show>
        </Pending>
      </Show>
    );
  }

  return { files, add, clear, zone, Button, Chosen };
}

function Chip(props: { file: File; onRemove: () => void }) {
  const { t } = useLingui();
  const picture = props.file.type.startsWith("image/");
  const src = picture ? URL.createObjectURL(props.file) : undefined;
  onCleanup(() => src && URL.revokeObjectURL(src));
  return (
    <span class="chip" data-testid="admin-ticket-chosen">
      <Show when={src} fallback={<Icon name="file" size={16} />}>
        <img src={src} alt="" />
      </Show>
      <bdi>{props.file.name}</bdi>
      <small>{fileSize(props.file.size)}</small>
      <button
        type="button"
        aria-label={t`Remove`}
        onClick={() => props.onRemove()}
      >
        <Icon name="x" size={14} />
      </button>
    </span>
  );
}

const Files = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    marginTop: "8px",
    "& .pic": {
      padding: 0,
      border: "1px solid var(--z-border-subtle)",
      borderRadius: "10px",
      overflow: "hidden",
      cursor: "zoom-in",
      background: "var(--z-bg-raised)",
      maxWidth: "260px",
      maxHeight: "200px",
      "& img": {
        display: "block",
        maxWidth: "260px",
        maxHeight: "200px",
        objectFit: "cover",
      },
    },
    "& .file": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "8px 12px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      textDecoration: "none",
      maxWidth: "320px",
      "& span": {
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        flex: 1,
      },
      "& bdi": {
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
      "& small": { color: "var(--z-fg-muted)", fontSize: "12px" },
      _hover: { borderColor: "var(--z-fg-muted)" },
    },
  },
});

const Lightbox = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 1000,
    display: "grid",
    placeItems: "center",
    padding: "40px",
    background: "rgba(0, 0, 0, 0.8)",
    cursor: "zoom-out",
    "& img": { maxWidth: "100%", maxHeight: "100%", borderRadius: "8px" },
    "& button": {
      position: "absolute",
      top: "16px",
      insetInlineEnd: "16px",
      width: "40px",
      height: "40px",
      borderRadius: "50%",
      border: "none",
      display: "grid",
      placeItems: "center",
      background: "rgba(255, 255, 255, 0.12)",
      cursor: "pointer",
      "--z-icon-color": "#fff",
    },
  },
});

const Pending = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    alignItems: "center",
    "& .chip": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      maxWidth: "260px",
      padding: "4px 6px 4px 8px",
      borderRadius: "8px",
      background: "var(--z-bg-raised)",
      border: "1px solid var(--z-border-subtle)",
      fontSize: "13px",
      "& img": {
        width: "24px",
        height: "24px",
        borderRadius: "4px",
        objectFit: "cover",
      },
      "& bdi": {
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
      "& small": {
        color: "var(--z-fg-muted)",
        fontSize: "11px",
        flexShrink: 0,
      },
      "& button": {
        border: "none",
        background: "transparent",
        padding: "2px",
        cursor: "pointer",
        display: "grid",
        placeItems: "center",
      },
    },
    "& .bad": { color: "var(--z-danger)", fontSize: "12px" },
  },
});
