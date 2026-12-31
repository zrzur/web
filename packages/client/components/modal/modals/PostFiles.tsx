import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useInstance } from "@revolt/instance";
import { IconButton } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * The files a new post starts with: chosen, or dropped here
 */
export function PostFiles(props: {
  files: File[];
  set: (files: File[]) => void;
  busy: boolean;
}) {
  const { t } = useLingui();
  const instance = useInstance();
  const [refused, setRefused] = createSignal(false);
  const most = () => instance.limits().message_attachments;

  function add(list: FileList | null | undefined) {
    const files = [...(list ?? [])];
    const max = instance.limits().file_upload_size_limits["attachments"];
    const fit = files.filter((file) => !max || file.size <= max);
    setRefused(fit.length < files.length);
    props.set([...props.files, ...fit].slice(0, most()));
  }

  return (
    <Root
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!props.busy) add(e.dataTransfer?.files);
      }}
    >
      <For each={props.files}>
        {(file) => (
          <Row>
            <Icon
              name={file.type.startsWith("image/") ? "image" : "file"}
              size={18}
            />
            <Name>{file.name}</Name>
            <IconButton
              size="xs"
              variant="standard"
              isDisabled={props.busy}
              aria-label={t`Remove ${file.name}`}
              onPress={() => props.set(props.files.filter((f) => f !== file))}
            >
              <Icon name="x" size={14} />
            </IconButton>
          </Row>
        )}
      </For>
      <Show when={props.files.length < most()}>
        <Choose data-busy={props.busy ? "" : undefined}>
          <input
            type="file"
            multiple
            disabled={props.busy}
            onChange={(e) => {
              add(e.currentTarget.files);
              e.currentTarget.value = "";
            }}
          />
          <Icon name="upload-simple" size={18} />
          <Trans>Upload file</Trans>
        </Choose>
      </Show>
      <Show when={refused()}>
        <span role="alert">
          <Trans>The file could not be uploaded. It may be too large.</Trans>
        </span>
      </Show>
    </Root>
  );
}

const Root = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    fontSize: "14px",
    "& [role=alert]": { color: "var(--z-danger)", fontSize: "13px" },
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    paddingBlock: "6px",
    paddingInline: "12px 6px",
    borderRadius: "var(--z-shape-field, var(--z-radius, 10px))",
    border: "1px solid var(--z-field-border)",
    background: "var(--z-field-bg)",
  },
});

const Name = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    unicodeBidi: "isolate",
  },
});

const Choose = styled("label", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: "8px",
    minHeight: "36px",
    paddingInline: "12px",
    borderRadius: "var(--z-shape-field, var(--z-radius, 10px))",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-raised)",
    cursor: "pointer",
    transition: "background 120ms ease",
    _hover: { background: "var(--z-card-bg-hover)" },
    "&:focus-within": {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "2px",
    },
    "&[data-busy]": { opacity: 0.5, cursor: "default" },
    // the native control stays for keyboards and screen readers only
    "& > input": {
      position: "absolute",
      opacity: 0,
      width: "1px",
      height: "1px",
      pointerEvents: "none",
    },
  },
});
