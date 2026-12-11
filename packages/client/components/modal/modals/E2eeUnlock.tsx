import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { passkeysAvailable } from "@revolt/client/e2ee/passkey";
import { Button, Column, Dialog, DialogProps, Text } from "@revolt/ui";

import { Modals } from "../types";

/**
 * Unlock end-to-end encryption on this device (0023): with a passkey, or
 * with the 12 recovery words. What is typed goes to the encryption Worker
 * and is not kept.
 */
export function E2eeUnlockModal(
  props: DialogProps & Modals & { type: "e2ee_unlock" },
) {
  const { t } = useLingui();
  const [words, setWords] = createSignal("");
  const [error, setError] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);

  async function attempt(run: () => Promise<boolean>, failed: string) {
    setBusy(true);
    setError(undefined);
    try {
      if (await run()) {
        setWords("");
        props.onClose();
      } else if (props.e2ee.status() === "elsewhere") {
        setError(t`Encryption is unlocked in another tab of this browser.`);
      } else setError(failed);
    } catch {
      setError(failed);
    } finally {
      setBusy(false);
    }
  }

  const unlockWords = () =>
    attempt(
      () =>
        props.e2ee.unlockWithWords(
          words().trim().toLowerCase().split(/\s+/).join(" "),
        ),
      t`These words do not unlock encryption. Check each word and try again.`,
    );

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Unlock encryption</Trans>}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Unlock with words</Trans>,
          onClick: () => {
            void unlockWords();
            return false;
          },
          isDisabled: busy() || words().trim().split(/\s+/).length !== 12,
        },
      ]}
      isDisabled={busy()}
    >
      <Column gap="lg">
        <Text class="body" size="medium">
          <Trans>
            Your encrypted chats open only on devices you unlock. The keys stay
            in this tab's memory until you lock, sign out or close it.
          </Trans>
        </Text>
        <Show when={passkeysAvailable()}>
          <div>
            <Button
              variant="filled"
              isDisabled={busy()}
              onPress={() =>
                attempt(
                  () => props.e2ee.unlockWithPasskey(),
                  t`That passkey does not unlock encryption. Try another one or use your recovery words.`,
                )
              }
            >
              <Trans>Unlock with a passkey</Trans>
            </Button>
          </div>
        </Show>
        <label>
          <Text class="label" size="medium">
            <Trans>Or type your 12 recovery words</Trans>
          </Text>
          <Words
            dir="ltr"
            lang="en"
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            rows={3}
            value={words()}
            data-e2ee-words
            onInput={(event) => setWords(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void unlockWords();
              }
            }}
          />
        </label>
        <Show when={error()}>
          <div role="alert" data-e2ee-error>
            <Text class="body" size="small">
              <span style={{ color: "var(--md-sys-color-error)" }}>
                {error()}
              </span>
            </Text>
          </div>
        </Show>
      </Column>
    </Dialog>
  );
}

export const Words = styled("textarea", {
  base: {
    display: "block",
    width: "100%",
    marginTop: "6px",
    padding: "10px 12px",
    fontFamily: "var(--fonts-monospace)",
    fontSize: "14px",
    borderRadius: "var(--borderRadius-md)",
    border: "1px solid var(--md-sys-color-outline-variant)",
    background: "var(--md-sys-color-surface-container-low)",
    color: "var(--md-sys-color-on-surface)",
    resize: "none",
  },
});
