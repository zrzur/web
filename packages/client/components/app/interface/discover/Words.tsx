import { For, Show, createSignal, onCleanup } from "solid-js";

import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Discover's filters as big words, the current one lit (Servers, Bots,
 * Teams, Tournaments: owner, 2026-12-08, "just words, the same on each tab")
 */
export const Words = styled("nav", {
  base: {
    position: "sticky",
    top: "64px",
    zIndex: 3,
    display: "flex",
    gap: "0 20px",
    minWidth: 0,
    marginBlock: "8px 0",
    paddingBlock: "4px",
    overflowX: "auto",
    scrollPaddingInline: "16px",
    scrollbarWidth: "none",
    background: "var(--dz-page)",
    "&::-webkit-scrollbar": { display: "none" },
    "& > a, & > button, & > [data-word-menu] > button": {
      flexShrink: 0,
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      minHeight: "44px",
      padding: 0,
      border: "none",
      background: "none",
      color: "var(--z-fg-muted)",
      font: "inherit",
      // the size of a section title, not of the page title: at 22 px the
      // words took three heavy rows (owner test, 2026-12-06)
      fontSize: "18px",
      lineHeight: "24px",
      fontWeight: 600,
      textDecoration: "none",
      whiteSpace: "nowrap",
      cursor: "pointer",
      "--z-icon-color": "currentColor",
      transition: "color 120ms cubic-bezier(0.2, 0, 0, 1)",
      _hover: { color: "var(--z-fg-primary)" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "-2px",
        borderRadius: "var(--z-shape-chip)",
      },
      // a short word ("All") still gets a 44 px target
      _phone: {
        fontSize: "16px",
        lineHeight: "24px",
        minWidth: "44px",
        justifyContent: "center",
      },
    },
    "& > [aria-current], & > [data-word-menu][data-chosen] > button": {
      color: "var(--z-fg-primary)",
    },
    "& > [data-word-menu] > button": { gap: "4px" },
    // a mouse has no sideways scroll: every word on the page, in as many rows
    // as it takes, which scroll away with it
    "@media (min-width: 601px)": {
      position: "static",
      flexWrap: "wrap",
      overflowX: "visible",
      // the words as on the old Discover (owner, 2026-12-08, later: the
      // chips "do not match, before was nicer"): the current one bright,
      // the others muted, a little more room between them
      gap: "4px 24px",
    },
    _phone: {
      top: 0,
      marginInline: "-16px",
      paddingInline: "16px",
      gap: "16px",
      // an open word menu is not cut by the sideways scroll
      "&:has([data-word-menu] [role=menu])": { overflowX: "visible" },
    },
  },
});

/**
 * A word with a caret that opens a short list (a second filter beside the
 * words, such as the language): lit once something other than the first
 * option is chosen
 */
export function WordMenu(props: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  "data-testid"?: string;
}) {
  const [open, setOpen] = createSignal(false);
  let root!: HTMLDivElement;

  const away = (event: PointerEvent) => {
    if (!root.contains(event.target as Node)) setOpen(false);
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape" && open()) {
      setOpen(false);
      root.querySelector<HTMLButtonElement>("button")?.focus();
    }
  };
  document.addEventListener("pointerdown", away);
  document.addEventListener("keydown", escape);
  onCleanup(() => {
    document.removeEventListener("pointerdown", away);
    document.removeEventListener("keydown", escape);
  });

  const current = () =>
    props.options.find((option) => option.value === props.value) ??
    props.options[0];

  return (
    <MenuRoot
      ref={root}
      data-word-menu
      data-chosen={props.value !== props.options[0]?.value ? "" : undefined}
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open()}
        aria-label={`${props.label}: ${current()?.label ?? ""}`}
        data-testid={props["data-testid"]}
        onClick={() => setOpen(!open())}
      >
        <span dir="auto">{current()?.label}</span>
        <Icon name="caret-down" size={16} />
      </button>
      <Show when={open()}>
        <Sheet role="menu" aria-label={props.label}>
          <For each={props.options}>
            {(option) => (
              <button
                type="button"
                role="menuitemradio"
                aria-checked={props.value === option.value}
                onClick={() => {
                  props.onChange(option.value);
                  setOpen(false);
                }}
              >
                <span dir="auto">{option.label}</span>
                <Show when={props.value === option.value}>
                  <Icon name="check" size={16} />
                </Show>
              </button>
            )}
          </For>
        </Sheet>
      </Show>
    </MenuRoot>
  );
}

const MenuRoot = styled("div", {
  base: {
    position: "relative",
    flexShrink: 0,
    display: "flex",
  },
});

/** The list on the popover sheet, as the app's menus */
const Sheet = styled("div", {
  base: {
    position: "absolute",
    zIndex: 20,
    insetBlockStart: "calc(100% + 4px)",
    insetInlineStart: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    minWidth: "200px",
    maxHeight: "320px",
    overflowY: "auto",
    padding: "6px",
    borderRadius: "var(--z-shape-menu, 12px)",
    border: "1px solid var(--z-popover-border)",
    background: "var(--z-float-sheen, none), var(--z-popover-bg)",
    boxShadow: "var(--z-popover-lift)",
    "& > button": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "8px",
      minHeight: "34px",
      paddingInline: "10px",
      border: "none",
      borderRadius: "var(--z-shape-row, 8px)",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "14px",
      textAlign: "start",
      whiteSpace: "nowrap",
      cursor: "pointer",
      "--z-icon-color": "var(--z-icon-active)",
      _hover: { background: "var(--z-float-hover)" },
      "&[aria-checked=true]": { fontWeight: 600 },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "-2px",
      },
      _phone: { minHeight: "44px" },
    },
  },
});
