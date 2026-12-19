import { onMount } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Button } from "@revolt/ui";

/**
 * A sign-in the desktop app started came back here: opens the app with
 * the service's answer (`zrzur://app/connections/<service>/return?…`),
 * where the app finishes the link with its own session. Works signed out.
 * The address is replaced at once, so the one-use code never stays in the
 * history.
 * @param props.target The app link, from `desktopReturnTarget`
 */
export function DesktopReturn(props: { target: string }) {
  const open = () => {
    window.location.href = props.target;
  };

  onMount(() => {
    window.history.replaceState(null, "", window.location.pathname);
    open();
  });

  return (
    <Base>
      <Card aria-live="polite">
        <h1>
          <Trans>Back to the Zrzur app</Trans>
        </h1>
        <p>
          <Trans>
            Zrzur opens to finish linking your account. You can close this page
            afterwards.
          </Trans>
        </p>
        <div>
          <Button onPress={open}>
            <Trans>Open Zrzur</Trans>
          </Button>
        </div>
      </Card>
    </Base>
  );
}

const Base = styled("main", {
  base: {
    width: "100%",
    minHeight: "100dvh",
    display: "flex",
    justifyContent: "center",
    padding: "32px 16px",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-frame)",
  },
});

const Card = styled("section", {
  base: {
    width: "min(100%, 460px)",
    height: "fit-content",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "12px",
    padding: "24px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",

    "& h1": {
      margin: 0,
      fontSize: "20px",
      lineHeight: "28px",
      fontWeight: 600,
    },
    "& p": {
      margin: 0,
      fontSize: "14px",
      lineHeight: "20px",
      color: "var(--z-fg-secondary)",
    },
  },
});
