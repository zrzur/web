import { For, JSX, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import { SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  BUILT_IN_BACKGROUNDS,
  type BuiltInBackground,
  backgroundEffectSupported,
  builtInBackgroundUrl,
  customBackground,
  prepareCustomBackground,
  setCustomBackground,
} from "../../../../../rtc/cameraBackground";

/**
 * Camera background: none, blur, one of our pictures, or the person's own.
 * Kept on this device; the person's picture stays in this browser. The
 * camera check above shows the result.
 */
export function CameraBackgroundOptions() {
  const { voice } = useState();
  const { t } = useLingui();
  const supported = backgroundEffectSupported();
  const [error, setError] = createSignal<"read" | "space">();
  let input: HTMLInputElement | undefined;

  const names: Record<BuiltInBackground, () => string> = {
    dusk: () => t`Dusk`,
    raspberry: () => t`Raspberry`,
    aurora: () => t`Aurora`,
    studio: () => t`Studio`,
  };

  const selected = (id: "off" | "blur" | BuiltInBackground | "custom") =>
    id === "off" || id === "blur"
      ? voice.cameraBackground === id
      : voice.cameraBackground === "image" && voice.cameraBackgroundImage === id;

  function choose(id: "off" | "blur" | BuiltInBackground | "custom") {
    setError();
    if (id === "off" || id === "blur") voice.cameraBackground = id;
    else {
      voice.cameraBackgroundImage = id;
      voice.cameraBackground = "image";
    }
  }

  async function add(file: File | undefined) {
    if (!file) return;
    setError();
    try {
      const picture = await prepareCustomBackground(file);
      if (!setCustomBackground(picture)) return setError("space");
      choose("custom");
    } catch (failure) {
      console.warn("[camera background] picture not read", failure);
      setError("read");
    }
  }

  function remove() {
    setCustomBackground(undefined);
    if (selected("custom")) choose("off");
  }

  return (
    <SettingsSection
      title={<Trans>Background</Trans>}
      description={
        supported ? (
          <Trans>
            Blur your room or replace it in calls. Done on this device; your
            own picture stays in this browser.
          </Trans>
        ) : (
          <Trans>
            This browser cannot change your background (it needs WebGL 2).
            Try another browser or the desktop app.
          </Trans>
        )
      }
    >
      <Grid role="radiogroup" aria-label={t`Camera background`}>
        <Tile
          label={t`Off`}
          checked={selected("off")}
          onSelect={() => choose("off")}
        >
          <Plain>
            <Icon name="prohibit" size={24} />
          </Plain>
        </Tile>
        <Tile
          label={t`Blur`}
          checked={selected("blur")}
          disabled={!supported}
          onSelect={() => choose("blur")}
        >
          <Blurred>
            <Icon name="user-focus" size={28} />
          </Blurred>
        </Tile>
        <For each={BUILT_IN_BACKGROUNDS}>
          {(id) => (
            <Tile
              label={names[id]()}
              checked={selected(id)}
              disabled={!supported}
              onSelect={() => choose(id)}
            >
              <img
                src={builtInBackgroundUrl(
                  id,
                  import.meta.env.BASE_URL,
                  location.href,
                )}
                alt=""
                loading="lazy"
                draggable={false}
              />
            </Tile>
          )}
        </For>
        <Show when={customBackground()}>
          {(picture) => (
            <Tile
              label={t`Your picture`}
              checked={selected("custom")}
              disabled={!supported}
              onSelect={() => choose("custom")}
              extra={
                <Remove
                  type="button"
                  aria-label={t`Remove your picture`}
                  title={t`Remove your picture`}
                  onClick={(event) => {
                    event.stopPropagation();
                    remove();
                  }}
                >
                  <Icon name="trash" size={16} />
                </Remove>
              }
            >
              <img src={picture()} alt="" draggable={false} />
            </Tile>
          )}
        </Show>
        <Show when={supported}>
          <AddTile
            type="button"
            onClick={() => input?.click()}
            aria-label={
              customBackground() ? t`Replace your picture` : t`Add a picture`
            }
          >
            <Icon name="plus" size={22} />
            <span>
              {customBackground() ? (
                <Trans>Replace</Trans>
              ) : (
                <Trans>Add a picture</Trans>
              )}
            </span>
          </AddTile>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={(event) => {
              void add(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </Show>
      </Grid>
      <Show when={error()}>
        <Problem role="alert">
          {error() === "space" ? (
            <Trans>
              This picture is too large to keep in this browser. Try a smaller
              one.
            </Trans>
          ) : (
            <Trans>This picture could not be read. Try a PNG or JPEG.</Trans>
          )}
        </Problem>
      </Show>
    </SettingsSection>
  );
}

/** One choice: a 16:9 card with its name below */
function Tile(props: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
  extra?: JSX.Element;
  children: JSX.Element;
}) {
  return (
    <Choice
      role="radio"
      aria-label={props.label}
      aria-checked={props.checked}
      aria-disabled={props.disabled || undefined}
      tabIndex={props.disabled ? -1 : 0}
      data-checked={props.checked || undefined}
      onClick={() => !props.disabled && props.onSelect()}
      onKeyDown={(event) => {
        if (props.disabled) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          props.onSelect();
        }
      }}
    >
      <Frame>
        {props.children}
        {props.extra}
      </Frame>
      <Name>{props.label}</Name>
    </Choice>
  );
}

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))",
    gap: "12px",
    paddingInline: "16px",
    paddingBlock: "4px 16px",
  },
});

const Choice = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    cursor: "pointer",
    outline: "none",
    borderRadius: "var(--z-shape-card)",
    "&[aria-disabled=true]": { cursor: "not-allowed", opacity: 0.45 },
    "&:focus-visible > div:first-child": {
      boxShadow: "0 0 0 2px var(--z-focus-ring, var(--md-sys-color-primary))",
    },
    "&[data-checked] > div:first-child": {
      boxShadow: "0 0 0 2px var(--md-sys-color-primary)",
    },
    "&:not([aria-disabled=true]):hover > div:first-child": {
      filter: "brightness(1.08)",
    },
  },
});

const Frame = styled("div", {
  base: {
    position: "relative",
    aspectRatio: "16 / 9",
    borderRadius: "var(--z-shape-card)",
    overflow: "hidden",
    background: "var(--z-bg-input, var(--md-sys-color-surface-container))",
    border: "1px solid var(--z-hairline, rgb(160 170 255 / .08))",
    transition: "box-shadow .12s ease, filter .12s ease",
    "& img": {
      display: "block",
      width: "100%",
      height: "100%",
      objectFit: "cover",
    },
  },
});

const Plain = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "100%",
    height: "100%",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const Blurred = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "100%",
    height: "100%",
    color: "var(--md-sys-color-on-surface)",
    background:
      "radial-gradient(circle at 25% 30%, rgb(224 25 95 / .45), transparent 55%), radial-gradient(circle at 80% 70%, rgb(76 91 212 / .45), transparent 55%), var(--z-bg-raised, #191B2A)",
  },
});

const Name = styled("span", {
  base: {
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--md-sys-color-on-surface-variant)",
    textAlign: "center",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Remove = styled("button", {
  base: {
    position: "absolute",
    insetBlockStart: "6px",
    insetInlineEnd: "6px",
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    color: "#fff",
    background: "rgb(0 0 0 / .55)",
    "&:hover": { background: "rgb(0 0 0 / .75)" },
    "&:focus-visible": {
      outline: "2px solid var(--md-sys-color-primary)",
    },
  },
});

const AddTile = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px",
    aspectRatio: "16 / 9",
    borderRadius: "var(--z-shape-card)",
    border: "1px dashed var(--z-border-strong, #2E3249)",
    background: "transparent",
    color: "var(--md-sys-color-on-surface-variant)",
    cursor: "pointer",
    fontSize: "13px",
    "&:hover": {
      color: "var(--md-sys-color-on-surface)",
      borderColor: "var(--md-sys-color-primary)",
    },
    "&:focus-visible": {
      outline: "2px solid var(--md-sys-color-primary)",
      outlineOffset: "2px",
    },
  },
});

const Problem = styled("p", {
  base: {
    margin: 0,
    paddingInline: "16px",
    paddingBlockEnd: "16px",
    fontSize: "13px",
    color: "var(--md-sys-color-error)",
  },
});
