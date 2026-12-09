import { Show, createSignal, createUniqueId, onCleanup } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

/**
 * The one place the word for a paid placement lives. To change "Ad" to
 * "Sponsored" edit the message below and its en/ar/de catalog entries
 * (Ad / Anzeige / إعلان). The explicit id keeps the short word from ever
 * sharing a catalog entry with some other "Ad".
 */
export function useAdWord() {
  const { t } = useLingui();
  return () => t({ id: "discover.paid.ad", message: "Ad" });
}

export function AdWord() {
  return <Trans id="discover.paid.ad">Ad</Trans>;
}

/**
 * Explains a paid placement in plain words: for whom, who paid, and how it
 * is placed. Not the same spot for everyone: the top row takes turns every
 * hour and boosted places move with the search. Never from personal data.
 */
export function WhyNote(props: { kind?: "servers" | "bots"; name?: string }) {
  const name = () => props.name ?? "";
  return (
    <Show
      when={props.kind === "bots"}
      fallback={
        <Trans>
          Paid placement for <bdi>{name()}</bdi>. A manager of this server paid
          for it. Paid listings take turns in the top row every hour, and
          boosted ones move with what you search for. It is not chosen using
          your data or messages.
        </Trans>
      }
    >
      <Trans>
        Paid placement for <bdi>{name()}</bdi>. The bot's owner paid for it.
        Paid listings take turns in the top row every hour, and boosted ones
        move with what you search for. It is not chosen using your data or
        messages.
      </Trans>
    </Show>
  );
}

const NOTE_WIDTH = 264;

/**
 * "Ad" label plus a "Why am I seeing this?" disclosure. Shown next to the
 * tier on every paid placement (cards, the Headline hero, details).
 */
export function AdLabel(props: { kind?: "servers" | "bots"; name?: string }) {
  const { t } = useLingui();
  const noteId = `why-ad-${createUniqueId()}`;
  const [open, setOpen] = createSignal(false);
  const [pos, setPos] = createSignal<{ top: number; left: number }>();
  let button!: HTMLButtonElement;
  let note: HTMLDivElement | undefined;

  function place() {
    const rect = button.getBoundingClientRect();
    const rtl = getComputedStyle(button).direction === "rtl";
    const wanted = rtl ? rect.right - NOTE_WIDTH : rect.left;
    const left = Math.max(
      8,
      Math.min(wanted, window.innerWidth - NOTE_WIDTH - 8),
    );
    setPos({ top: rect.bottom + 8, left });
  }

  // capture phase: Escape closes only the note, never the dialog behind it
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    close(true);
  };
  const onDown = (e: PointerEvent) => {
    const target = e.target as Node;
    if (!button.contains(target) && !note?.contains(target)) close(false);
  };
  const onResize = () => close(false);
  // scrolling closes the note only when the "?" it hangs from has moved
  // (incidental scroll events, e.g. late layout, must not close it)
  const onScroll = () => {
    const wanted = pos();
    if (!wanted || !button.isConnected) return close(false);
    if (Math.abs(button.getBoundingClientRect().bottom + 8 - wanted.top) > 2)
      close(false);
  };

  function close(restoreFocus: boolean) {
    if (!open()) return;
    setOpen(false);
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("pointerdown", onDown, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onResize);
    if (restoreFocus) button?.focus();
  }

  function toggle(e: Event) {
    // the card behind opens details on click
    e.stopPropagation();
    if (open()) return close(true);
    place();
    setOpen(true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    // focus moves into the note, so a screen reader reads it
    queueMicrotask(() => note?.focus({ preventScroll: true }));
  }
  onCleanup(() => close(false));

  return (
    <Wrap
      data-testid="ad-label"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {/* the word itself opens the note: no "?" beside it (owner,
          2026-12-06); the question stays in its name and tip */}
      <WhyButton
        ref={button}
        type="button"
        data-testid="ad-why"
        title={t`Why am I seeing this?`}
        aria-expanded={open()}
        aria-controls={noteId}
        onClick={toggle}
      >
        <AdWord />
        <Hidden>
          <Trans>Why am I seeing this?</Trans>
        </Hidden>
      </WhyButton>
      <Show when={open() && pos()}>
        <Portal>
          <Note
            ref={note}
            id={noteId}
            data-testid="ad-note"
            role="dialog"
            tabIndex={-1}
            aria-label={t`Why am I seeing this?`}
            style={{ top: `${pos()!.top}px`, left: `${pos()!.left}px` }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              // Tab leaves the note and goes back to the "?" it belongs to
              if (e.key === "Tab") {
                e.preventDefault();
                close(true);
              }
            }}
          >
            <strong>
              <Trans>Why am I seeing this?</Trans>
            </strong>
            <p>
              <WhyNote kind={props.kind} name={props.name} />
            </p>
          </Note>
        </Portal>
      </Show>
    </Wrap>
  );
}

const Wrap = styled("span", {
  base: { display: "inline-flex", alignItems: "center" },
});

/** "Ad" in the same pill as the tier beside it, and the way to the note */
const WhyButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    height: "24px",
    paddingInline: "8px",
    borderRadius: "999px",
    // the same plate as the tier pill beside it (Cards Pill)
    background: "var(--dz-glass, var(--z-bg-raised))",
    border: "1px solid var(--dz-edge)",
    color: "var(--z-fg-primary)",
    font: "inherit",
    fontSize: "12px",
    fontWeight: 700,
    lineHeight: 1,
    cursor: "pointer",
    _hover: {
      background:
        "color-mix(in srgb, var(--z-fg-primary) 10%, var(--dz-glass, var(--z-bg-raised)))",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "1px",
    },
    position: "relative",
    // phones: a 44 px tap area round the small pill
    _phone: {
      "&::after": { content: "''", position: "absolute", inset: "-10px -4px" },
    },
  },
});

/** read out, not drawn */
const Hidden = styled("span", {
  base: {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
  },
});

const Note = styled("div", {
  base: {
    position: "fixed",
    // above the details dialog; the theme has no stacking tokens yet
    zIndex: "var(--z-layer-popover, 1000)",
    width: "264px",
    maxWidth: "calc(100vw - 16px)",
    padding: "12px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    boxShadow: "var(--z-box-shadow)",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
    lineHeight: "20px",
    outline: "none",
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "& p": { margin: "4px 0 0", color: "var(--z-fg-secondary)" },
  },
});
