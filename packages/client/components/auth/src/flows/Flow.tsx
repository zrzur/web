import { JSX, Match, Show, Switch } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { A } from "@revolt/routing";
import { Button } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Card that holds every logged-out flow, so login, sign-up, reset, verify
 * and the code step share one width, padding, type scale and action layout
 * (owner reference, 2026-12-07: the form in a box; then 480 px wide with
 * 52 px controls, so it belongs with the app's own 44 px fields).
 *
 * The card's surface is one step lighter than the page, with the shared
 * box hairline and a soft light along its top edge. Inside it the fields
 * and the primary button are 52 px. Phones keep the card at full width
 * with less padding; very narrow screens drop the frame, so the page itself
 * is the surface and every pixel goes to the form.
 */
export const FlowBase = styled("div", {
  base: {
    position: "relative",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: "32px",
    width: "100%",
    padding: "40px",
    color: "var(--z-fg-primary)",
    background: "var(--z-card-solid, var(--z-bg-sidebar))",
    // the hairline every box has
    border: "1px solid var(--z-card-border, var(--z-border-soft))",
    borderRadius: "var(--z-radius-lg, 16px)",
    // the shared box lift: an inset light line and a soft shadow below
    boxShadow: "var(--z-card-lift)",
    // a gentle rise the first time the card appears; route changes inside
    // it slide on their own (AuthPage)
    animation: "authCardIn 360ms var(--z-ease-standard, ease) both",
    _motionReduce: { animation: "none" },

    // a soft highlight on the top edge, brightest in the middle (invisible
    // on the light theme's white card, where the hairline does the work)
    "&::before": {
      content: '""',
      position: "absolute",
      insetInline: "32px",
      top: "-1px",
      height: "1px",
      background:
        "linear-gradient(90deg, transparent, rgb(255 255 255 / 0.18), transparent)",
      pointerEvents: "none",
    },

    // fields: 52 px, radius 12, label above, filled surface
    "& .z-auth-form": { gap: "24px" },
    "& .z-text-field": { gap: "10px" },
    "& .z-text-field label": {
      fontSize: "14px",
      lineHeight: "20px",
    },
    "& .z-text-field [data-invalid]": {
      minHeight: "52px",
      paddingInline: "16px",
      borderRadius: "12px",
    },
    "& .z-text-field input": {
      fontSize: "16px",
      lineHeight: "24px",
      paddingBlock: "13px",
      // an address typed in Arabic keeps its order (an "@" or a full stop
      // at the end stays at the end): the text takes its direction from its
      // own first letter, and still sits at the right, under its label
      _rtl: {
        unicodeBidi: "plaintext",
        textAlign: "right",
      },
    },
    // the eye: a 40 px target inside the field
    "& .z-text-field [data-invalid] > button": {
      width: "40px",
      height: "40px",
      marginInlineEnd: "-10px",
      marginBlock: 0,
      borderRadius: "10px",
    },
    "& .z-text-field [role='alert']": {
      fontSize: "13px",
      lineHeight: "18px",
    },

    // the primary action: as tall as the fields
    "& .z-auth-button > button": {
      height: "52px",
      borderRadius: "12px",
      fontSize: "16px",
    },
    "& [data-back]": { minHeight: "52px", borderRadius: "12px" },

    // phones: full width, smaller padding, 56 px controls
    "@media (max-width: 640px)": {
      gap: "28px",
      padding: "32px 24px",
      "&::before": { insetInline: "24px" },
      "& .z-auth-form": { gap: "20px" },
      "& .z-text-field [data-invalid]": {
        minHeight: "56px",
        paddingInline: "16px",
      },
      "& .z-text-field input": { paddingBlock: "15px" },
      "& .z-auth-button > button": { height: "56px" },
      "& [data-back]": { minHeight: "56px" },
    },

    // very narrow screens: no frame, the page is the surface
    "@media (max-width: 360px)": {
      padding: "8px 0",
      background: "transparent",
      border: "none",
      boxShadow: "none",
      "&::before": { display: "none" },
    },
  },
});

const Heading = styled("div", {
  base: {
    textAlign: "center",
    textWrap: "balance",

    "& h1": {
      margin: 0,
      color: "var(--z-header-primary, var(--z-fg-primary))",
      // the largest size on the type scale; the next one down on phones
      fontSize: "28px",
      fontWeight: 700,
      lineHeight: "36px",
      textWrap: "balance",
      "@media (max-width: 640px)": { fontSize: "24px", lineHeight: "32px" },
      // Arabic letters need more room above and below
      "&:lang(ar)": {
        lineHeight: "44px",
        "@media (max-width: 640px)": { lineHeight: "38px" },
      },
    },

    "& p": {
      margin: "8px 0 0",
      color: "var(--z-fg-secondary)",
      fontSize: "16px",
      lineHeight: "24px",
      textWrap: "pretty",
      "&:lang(ar)": { lineHeight: "28px" },
    },
  },
});

/**
 * Row at the end of a flow: an optional way back on the inline start, then
 * the primary action, which takes the remaining width
 */
const Actions = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    marginTop: "8px",

    "& > :not([data-back])": { flex: "1 1 auto", minWidth: 0 },
    // a long label (German) wraps instead of pushing the card wider
    "@media (max-width: 360px)": { flexWrap: "wrap-reverse" },
  },
});

const backStyle = {
  display: "inline-flex",
  flex: "0 0 auto",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
  minHeight: "44px",
  paddingInline: "12px",
  border: "none",
  borderRadius: "10px",
  background: "transparent",
  color: "var(--z-fg-secondary)",
  font: "inherit",
  fontSize: "15px",
  fontWeight: 500,
  textDecoration: "none",
  whiteSpace: "nowrap",
  cursor: "pointer",
  "--z-icon-color": "currentColor",
  transition:
    "background-color var(--z-motion-fast, 120ms) ease, color var(--z-motion-fast, 120ms) ease",
  _motionReduce: { transition: "none" },
  _hover: { color: "var(--z-fg-primary)", background: "var(--z-nav-hover)" },
  _focusVisible: { outline: "2px solid var(--z-focus)", outlineOffset: "2px" },
  // the arrow points the way back in right-to-left languages too
  // direction icons turn by themselves in right-to-left (styles.css)
} as const;

const BackLink = styled(A, { base: backStyle });
const BackButton = styled("button", { base: backStyle });

/**
 * The actions of a flow: "Back" (a link or a handler) and the primary action
 */
export function FlowActions(props: {
  /** Where "Back" goes, or what it does */
  back?: string | (() => void);
  /** Label for the way back (default "Back") */
  backLabel?: JSX.Element;
  children?: JSX.Element;
}) {
  const label = () => (
    <>
      <Icon name="arrow-left" size={18} />
      {props.backLabel ?? <Trans>Back</Trans>}
    </>
  );

  return (
    <Actions>
      <Show when={props.back}>
        {(back) => {
          const target = back();
          return typeof target === "string" ? (
            <BackLink href={target} data-back>
              {label()}
            </BackLink>
          ) : (
            <BackButton type="button" onClick={target} data-back>
              {label()}
            </BackButton>
          );
        }}
      </Show>
      {props.children}
    </Actions>
  );
}

/**
 * Quiet links under a flow's actions (forgot password, resend link)
 */
export const FlowLinks = styled("nav", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "4px 24px",
    width: "100%",
    // the card's gap is for blocks; these links belong to the form above
    marginTop: "-8px",

    "& a": {
      display: "inline-flex",
      alignItems: "center",
      minHeight: "36px",
      paddingInline: "4px",
      borderRadius: "var(--z-radius-xs, 4px)",
      color: "var(--z-link)",
      fontSize: "15px",
      fontWeight: 500,
      textDecoration: "none",
      _phone: { minHeight: "44px" },
      _hover: { textDecoration: "underline" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
    },

    // a link that changes the step instead of the page
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      minHeight: "36px",
      paddingInline: "4px",
      border: "none",
      background: "transparent",
      borderRadius: "var(--z-radius-xs, 4px)",
      color: "var(--z-link)",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 500,
      cursor: "pointer",
      _phone: { minHeight: "44px" },
      _hover: { textDecoration: "underline" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
    },
  },
});

/** One style for every small help link of the flows (13 px, link colour) */
const helpLink = {
  color: "var(--z-link)",
  fontSize: "13px",
  lineHeight: "20px",
  fontWeight: 500,
  textDecoration: "none",
  _phone: { minHeight: "44px" },
  _hover: { textDecoration: "underline" },
  _focusVisible: {
    outline: "2px solid var(--z-focus)",
    outlineOffset: "2px",
  },
} as const;

/**
 * Two small links on one row right under a form's fields, at its two ends
 * (resend the email, forgot password): help that is there without a list
 * of links under the button
 */
export const FlowHelpRow = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: "4px 16px",
    marginBlockStart: "-8px",

    "& a": {
      display: "inline-flex",
      alignItems: "center",
      minHeight: "24px",
      borderRadius: "var(--z-radius-xs, 4px)",
      ...helpLink,
    },
  },
});

/**
 * A small link on a field's label row ("Forgot password?"), in the same
 * style as the help row's links
 */
export const FlowLabelLink = styled(A, {
  base: {
    ...helpLink,
    display: "inline-flex",
    alignItems: "center",
    minHeight: "24px",
    borderRadius: "var(--z-radius-xs, 4px)",
    flexShrink: 0,
    // phones: still a 44 px target, without making the label's row taller
    // than the other fields' rows
    _phone: { minHeight: "44px", marginBlock: "-12px" },
  },
});

/** Flow text that isn't a heading (notices, explanations) */
export const FlowText = styled("p", {
  base: {
    margin: 0,
    color: "var(--z-fg-secondary)",
    fontSize: "15px",
    lineHeight: "24px",
    "&:lang(ar)": { lineHeight: "26px" },
  },
});

const ButtonSlot = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    "& > button": { width: "100%" },
  },
});

const Spinner = styled("span", {
  base: {
    width: "16px",
    height: "16px",
    flexShrink: 0,
    borderRadius: "50%",
    border: "2px solid currentColor",
    borderInlineEndColor: "transparent",
    animation: "spin 700ms linear infinite",
    // no spinning with reduced motion: a still ring still says "waiting"
    _motionReduce: { animation: "none", opacity: 0.7 },
  },
});

const VisuallyHidden = styled("span", {
  base: {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
  },
});

/**
 * Primary button of a flow, 44 px high. While waiting on the server it
 * shows a spinner and says so to screen readers; a press while busy does
 * nothing (forms also refuse a second submit). It isn't greyed out, as
 * nothing is wrong.
 */
export function AuthButton(props: {
  type?: "submit" | "button";
  status?: "ready" | "submitting" | "success";
  onPress?: () => void;
  children: JSX.Element;
}) {
  const { t } = useLingui();
  const busy = () =>
    props.status === "submitting" || props.status === "success";

  return (
    <ButtonSlot class="z-auth-button">
      <Button
        type={props.type ?? "button"}
        size="xl"
        onPress={() => !busy() && props.onPress?.()}
      >
        <Switch>
          <Match when={props.status === "submitting"}>
            <Spinner aria-hidden="true" />
          </Match>
          <Match when={props.status === "success"}>
            <Icon name="check-circle" size={18} aria-hidden="true" />
          </Match>
        </Switch>
        {props.children}
      </Button>
      <VisuallyHidden role="status">
        {props.status === "submitting" ? t`Please wait…` : ""}
      </VisuallyHidden>
    </ButtonSlot>
  );
}

/**
 * Development-only shortcuts (mock submissions) appear with ?mock in the
 * address, so they never cover the real screens while testing
 */
export function showDevMocks() {
  return (
    import.meta.env.DEV && new URLSearchParams(location.search).has("mock")
  );
}

/**
 * Common heading for all logged-out flows.
 */
export function FlowTitle(props: {
  children: JSX.Element;
  subtitle?: JSX.Element;
}) {
  return (
    <Heading>
      <h1>{props.children}</h1>
      <Show when={props.subtitle}>
        <p>{props.subtitle}</p>
      </Show>
    </Heading>
  );
}
