import { useLingui } from "@lingui/solid/macro";
import { Show } from "solid-js";
import { styled } from "styled-system/jsx";

import { useVoice } from "@revolt/rtc";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * An end-to-end encrypted call (0029): a lock while everyone encrypts, a
 * warning while someone does not or cannot be decrypted; nothing in a plain
 * call. Like Discord, "encrypted" itself is told in the connection details
 * (`footer`); elsewhere in the call (`warningsOnly`) only a warning shows,
 * as it must not wait for a click. `iconOnly` where a line has no room.
 */
export function CallEncryptionLock(props: {
  iconOnly?: boolean;
  warningsOnly?: boolean;
  footer?: boolean;
}) {
  const voice = useVoice();
  const { t } = useLingui();
  const text = () => {
    switch (voice.callEncryption()) {
      case "on":
        return props.warningsOnly ? undefined : t`End-to-end encrypted`;
      case "partial":
        return t`Not everyone in this call is encrypted`;
      case "failing":
        return t`Can't decrypt someone in this call. They may need to update the app.`;
      default:
        return undefined;
    }
  };
  return (
    <Show when={text()}>
      <CallLock
        data-call-e2ee={voice.callEncryption()}
        warn={voice.callEncryption() !== "on"}
        footer={props.footer}
        role={props.iconOnly ? "img" : undefined}
        aria-label={props.iconOnly ? text() : undefined}
        title={props.iconOnly ? text() : undefined}
      >
        <LockBox>
          <Icon
            name={
              voice.callEncryption() === "on"
                ? "lock-simple"
                : "lock-simple-open"
            }
            size={14}
          />
        </LockBox>
        <Show when={!props.iconOnly}>
          <span>{text()}</span>
        </Show>
      </CallLock>
    </Show>
  );
}

/** The lock, as tall as one line of the text and centred in it */
const LockBox = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
    height: "1lh",
  },
});

/** The call's end-to-end encryption: a lock, or a warning in its colour */
const CallLock = styled("span", {
  base: {
    display: "inline-flex",
    // the lock stays beside the first line when a warning wraps
    alignItems: "flex-start",
    gap: "4px",
    minWidth: 0,
    marginInlineStart: "var(--gap-md)",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 500,
    whiteSpace: "normal",
    color: "var(--z-fg-secondary)",
  },
  variants: {
    warn: {
      true: { color: "var(--z-status-warning)" },
    },
    // the last line of the connection details, in green as Discord does
    footer: {
      true: {
        display: "flex",
        marginInlineStart: 0,
        padding: "6px 10px",
        borderRadius: "6px",
        color: "var(--z-status-success)",
        background:
          "color-mix(in srgb, var(--z-status-success) 12%, transparent)",
        "--z-icon-color": "currentColor",
      },
    },
  },
  compoundVariants: [
    {
      warn: true,
      footer: true,
      css: {
        color: "var(--z-status-warning)",
        background:
          "color-mix(in srgb, var(--z-status-warning) 12%, transparent)",
      },
    },
  ],
});
