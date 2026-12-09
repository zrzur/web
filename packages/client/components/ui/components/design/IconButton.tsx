import { mergeProps, Show, splitProps } from "solid-js";
import { JSX } from "solid-js/jsx-runtime";

import { AriaButtonProps, createButton } from "@solid-aria/button";
import { cva } from "styled-system/css/cva";

import { Ripple } from "./Ripple";
import { typography } from "./Text";

type Props = Omit<
  Parameters<typeof iconButton2>[0] &
    AriaButtonProps &
    JSX.DirectiveAttributes &
    Pick<
      JSX.ButtonHTMLAttributes<HTMLButtonElement>,
      "role" | "tabIndex" | "aria-selected" | "aria-pressed" | "style"
    >,
  "onClick" | "disabled"
>;

/**
 * Icon buttons help people take minor actions with one tap
 *
 * @specification https://m3.material.io/components/icon-buttons
 */
export function IconButton(props: Props) {
  const [passthrough, propsRest] = splitProps(props, [
    "aria-selected",
    "aria-pressed",
    "tabIndex",
    "role",
    "style",
  ]);

  const [style, rest] = splitProps(propsRest, [
    "size",
    "shape",
    "width",
    "variant",
    "_compositionSendMessage",
  ]);
  let ref: HTMLButtonElement | undefined;

  const [btn, noBtnRest] = splitProps(rest, ["onPress"]);

  //Emulate delay of native onClick
  // See issue https://github.com/solidjs-community/solid-aria/issues/84
  // Delay must be at least 32ms for Safari
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onPress = (e: any) => setTimeout(() => btn.onPress?.(e), 32),
    btnRest = mergeProps(noBtnRest, { onPress, preventFocusOnPress: true });

  const { buttonProps } = createButton(btnRest, () => ref);
  return (
    <button
      {...passthrough}
      {...buttonProps}
      ref={ref}
      class={iconButton2({
        ...style,
        disabled: buttonProps.disabled,
      })}
      // @codegen directives props=rest include=floating
    >
      {/* icon-only buttons change colour; only filled/tonal/outlined
          buttons (which already have a shape) get the press ripple */}
      <Show
        when={
          !buttonProps.disabled &&
          ["filled", "tonal", "outlined"].includes(style.variant ?? "")
        }
      >
        <Ripple />
      </Show>
      {rest.children}
    </button>
  );
}

const iconButton2 = cva({
  base: {
    // phones: a 44 px tap target, whatever the drawn size (phone rules)
    _phone: { minWidth: "44px", minHeight: "44px" },
    ...typography.raw(),

    // for <Ripple />:
    position: "relative",

    // ensure it's always 1:1
    aspectRatio: "1/1",

    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",

    fontWeight: 500,
    fontFamily: "inherit",

    cursor: "pointer",
    border: "none",
    transition: "var(--transitions-fast) all",

    color: "var(--colour)",
    fill: "var(--colour)",
  },
  variants: {
    variant: {
      // the same fills and steps as <Button>, so an icon button beside a
      // text button belongs with it
      filled: {
        background: "var(--z-accent-fill, var(--z-accent))",
        "--colour": "var(--z-on-accent)",
        "&:hover:not(:disabled)": { background: "var(--z-accent-hover)" },
        "&:active:not(:disabled)": { background: "var(--z-accent-pressed)" },
      },
      tonal: {
        background: "var(--z-btn-tonal-bg, var(--z-btn-surface-bg))",
        border:
          "1px solid var(--z-btn-tonal-border, var(--z-btn-surface-border))",
        "--colour": "var(--z-fg-primary)",
        "&:hover:not(:disabled)": {
          background: "var(--z-btn-tonal-hover, var(--z-btn-surface-hover))",
        },
        "&:active:not(:disabled)": {
          background: "var(--z-btn-tonal-pressed, var(--z-slate-3))",
        },
      },
      outlined: {
        background: "transparent",
        border: "1px solid var(--z-btn-outline-border)",
        "--colour": "var(--z-fg-secondary)",
        "&:hover:not(:disabled)": {
          background: "var(--z-nav-hover)",
          "--colour": "var(--z-fg-primary)",
        },
        "&:active:not(:disabled)": { background: "var(--z-nav-selected)" },
      },
      standard: {
        "--colour": "var(--z-fg-muted)",
        "--z-icon-color": "var(--z-icon-muted)",
        background: "transparent",
        "&:hover": {
          "--colour": "var(--z-fg-primary)",
          "--z-icon-color": "var(--z-icon-hover)",
        },
        "&[aria-pressed='true']": {
          "--colour": "var(--z-icon-active)",
          "--z-icon-color": "var(--z-icon-active)",
        },
      },

      _header: {
        "--colour": "white",
      },

      // compact desktop header/toolbar action: states are colour only,
      // never a background shape behind the icon
      toolbar: {
        height: "32px !important",
        paddingInline: "0 !important",
        borderRadius: "var(--z-radius-sm, 6px) !important",
        background: "transparent",
        "--colour": "var(--z-fg-muted)",
        "--z-icon-color": "var(--z-icon-muted)",
        "&:hover": {
          "--colour": "var(--z-fg-primary)",
          "--z-icon-color": "var(--z-icon-hover)",
        },
        "&[aria-pressed='true']": {
          "--colour": "var(--z-icon-active)",
          "--z-icon-color": "var(--z-icon-active)",
        },
        _focusVisible: {
          outline: "2px solid var(--z-focus)",
          outlineOffset: "-2px",
        },
      },
    },
    size: {
      xs: {
        height: "32px",
      },
      sm: {
        height: "40px",
      },
      md: {
        height: "56px",
      },
      lg: {
        height: "96px",
      },
      xl: {
        height: "136px",
      },
    },
    shape: {
      round: {
        borderRadius: "var(--borderRadius-full)",
      },
      square: {},
    },
    width: {
      narrow: {},
      default: {},
      wide: {},
    },
    /**
     * Whether the button is disabled
     */
    disabled: {
      true: {
        cursor: "not-allowed",
      },
      false: {},
    },
    _compositionSendMessage: {
      true: {
        width: "48px",
        aspectRatio: "unset",
        height: "100% !important",
        borderEndRadius: "var(--borderRadius-xl)",
      },
    },
  },
  defaultVariants: {
    variant: "standard",
    width: "default",
    shape: "round",
    size: "sm",
    disabled: false,
    _compositionSendMessage: false,
  },
  compoundVariants: [
    // disabled styles
    {
      variant: ["filled", "tonal", "outlined"],
      disabled: true,
      css: {
        // the one disabled look (was --color, which nothing read)
        opacity: "var(--z-disabled-opacity, 0.5)",
      },
    },
    {
      // icon-only: dimmed colour, no background
      variant: "standard",
      disabled: true,
      css: {
        "--colour": "var(--z-fg-disabled)",
        "--z-icon-color": "var(--z-fg-disabled)",
        background: "transparent",
      },
    },

    {
      size: ["xs", "sm"],
      width: "narrow",
      css: {
        paddingInline: "4px",
      },
    },
    {
      size: "xs",
      width: "default",
      css: {
        paddingInline: "6px",
      },
    },
    {
      size: "xs",
      width: "wide",
      css: {
        paddingInline: "10px",
      },
    },
    {
      size: "sm",
      width: "default",
      css: {
        paddingInline: "8px",
      },
    },
    {
      size: "sm",
      width: "wide",
      css: {
        paddingInline: "14px",
      },
    },
    {
      size: "md",
      width: "narrow",
      css: {
        paddingInline: "12px",
      },
    },
    {
      size: "md",
      width: "default",
      css: {
        paddingInline: "16px",
      },
    },
    {
      size: "md",
      width: "wide",
      css: {
        paddingInline: "24px",
      },
    },
    {
      size: "lg",
      width: "narrow",
      css: {
        paddingInline: "16px",
      },
    },
    {
      size: "lg",
      width: "default",
      css: {
        paddingInline: "32px",
      },
    },
    {
      size: "lg",
      width: "wide",
      css: {
        paddingInline: "48px",
      },
    },
    {
      size: "xl",
      width: "narrow",
      css: {
        paddingInline: "32px",
      },
    },
    {
      size: "xl",
      width: "default",
      css: {
        paddingInline: "48px",
      },
    },
    {
      size: "xl",
      width: "wide",
      css: {
        paddingInline: "72px",
      },
    },
    {
      size: ["xs", "sm"],
      shape: "square",
      css: {
        borderRadius: "var(--z-shape-button, var(--z-radius))",
      },
    },
    {
      size: "md",
      shape: "square",
      css: {
        borderRadius: "var(--z-shape-card)",
      },
    },
    {
      size: ["lg", "xl"],
      shape: "square",
      css: {
        borderRadius: "var(--z-shape-dialog)",
      },
    },
  ],
});
