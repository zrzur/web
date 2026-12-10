import { JSX, Match, Show, Switch, createSignal } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Zrzur Shield: a picture or video from someone who isn't a friend, in a
 * direct message or a group.
 *
 * - `blur`: drawn blurred under a cover that says why, with Show
 * - `block`: not in the page at all; a tile says media was hidden
 * - nothing: the media as it is
 *
 * The caller decides (`mediaShieldFor` in `@revolt/client/shield`). With
 * `fill` it takes the whole reserved media box, otherwise its own size.
 */
export function ShieldedMedia(props: {
  shield?: "blur" | "block";
  fill?: boolean;
  /**
   * Why it is covered: from someone who isn't a friend (Zrzur Shield), or
   * flagged by the sensitive-media filter on this device
   */
  reason?: "stranger" | "sensitive";
  children: JSX.Element;
}) {
  const [shown, setShown] = createSignal(false);

  return (
    <Switch fallback={props.children}>
      <Match when={props.shield === "block"}>
        <Hidden data-shield="block" data-fill={props.fill ? "" : undefined}>
          <Icon name="eye-slash" size={20} />
          <span>
            <Show
              when={props.reason === "sensitive"}
              fallback={<Trans>Media hidden by Zrzur Shield</Trans>}
            >
              <Trans>Sensitive picture hidden</Trans>
            </Show>
          </span>
        </Hidden>
      </Match>
      <Match when={props.shield === "blur" && !shown()}>
        <Frame data-shield="blur" data-fill={props.fill ? "" : undefined}>
          <Blurred data-blurred aria-hidden="true" inert={true}>
            {props.children}
          </Blurred>
          <Cover>
            <Icon name="shield-check" size={20} />
            <span>
              <Show
                when={props.reason === "sensitive"}
                fallback={
                  <Trans>
                    Zrzur Shield blurred this because it's from someone who
                    isn't your friend.
                  </Trans>
                }
              >
                <Trans>
                  This picture may be sensitive. Your device checked it; nothing
                  was sent anywhere.
                </Trans>
              </Show>
            </span>
            <ShowButton
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setShown(true);
              }}
            >
              <Trans>Show</Trans>
            </ShowButton>
          </Cover>
        </Frame>
      </Match>
    </Switch>
  );
}

const Frame = styled("div", {
  base: {
    position: "relative",
    overflow: "hidden",
    borderRadius: "var(--borderRadius-md)",
    maxWidth: "100%",
    // its own size (link previews): room for the words on the cover
    minHeight: "120px",
    "&[data-fill]": {
      width: "100%",
      height: "100%",
      minHeight: 0,
    },
    // in a reserved media box the media fills it, as it would without
    // the cover (SizedContent)
    "&[data-fill] > [data-blurred] > *": {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      display: "block",
      objectFit: "contain",
      objectPosition: "center",
    },
  },
});

const Blurred = styled("div", {
  base: {
    width: "100%",
    height: "100%",
    filter: "blur(32px)",
    // the cover is the only thing to press while it is blurred
    pointerEvents: "none",
    userSelect: "none",
  },
});

const Cover = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "12px",
    boxSizing: "border-box",
    textAlign: "center",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 500,
    color: "var(--z-fg-primary)",
    background: "color-mix(in srgb, var(--z-bg-raised) 55%, transparent)",
  },
});

const ShowButton = styled("button", {
  base: {
    font: "inherit",
    fontWeight: 600,
    cursor: "pointer",
    padding: "6px 16px",
    minHeight: "32px",
    borderRadius: "999px",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-floating)",
    border: "1px solid var(--z-border-soft)",
    "&:hover": { background: "var(--z-hover)" },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    // phones: a 44 px tap target
    _phone: { minHeight: "44px" },
  },
});

const Hidden = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "12px 16px",
    boxSizing: "border-box",
    maxWidth: "100%",
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    background: "var(--z-bg-raised)",
    border: "1px solid var(--z-border-soft)",
    borderRadius: "var(--borderRadius-md)",
    "&[data-fill]": {
      width: "100%",
      height: "100%",
    },
  },
});
