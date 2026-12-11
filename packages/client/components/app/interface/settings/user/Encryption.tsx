import { For, Match, Show, Switch, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { e2eeOf } from "@revolt/client/e2ee";
import { passkeysAvailable } from "@revolt/client/e2ee/passkey";
import { useModals } from "@revolt/modal";
import {
  Button,
  Column,
  Row,
  SettingsRow,
  SettingsSection,
  Text,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { confirmPositions } from "./encryptionWords";

/**
 * Settings → My account → Encryption (0023): end-to-end encryption of
 * direct messages and groups. Switch it on (12 recovery words, optionally a
 * passkey), unlock this device, lock it, add a passkey, new words.
 */
export function EncryptionSettings() {
  const client = useClient();
  const { t } = useLingui();
  const { openModal, mfaFlow, showError } = useModals();
  const e2ee = () => e2eeOf(client());
  const [passkeys, setPasskeys] = createSignal<string[]>([]);
  const [shownWords, setShownWords] = createSignal<string>();
  const [startingOver, setStartingOver] = createSignal(false);

  onMount(() => {
    void e2ee().refresh();
    // changing how encryption unlocks asks who you are first
    e2ee().confirmIdentity = async () => {
      const ticket = await mfaFlow(await client().account.mfa());
      return ticket?.token;
    };
  });

  const loadPasskeys = () =>
    e2ee()
      .passkeys()
      .then(setPasskeys)
      .catch(() => setPasskeys([]));

  return (
    <Column gap="xl">
      <SettingsSection
        title={<Trans>End-to-end encryption</Trans>}
        description={
          <Trans>
            Direct messages and groups can be end-to-end encrypted: only the
            people in the chat can read them, on devices they unlocked. Zrzur's
            servers keep only data they cannot read. Who talks to whom, and
            when, is still visible to the server.
          </Trans>
        }
      >
        <Switch>
          <Match when={e2ee().status() === "unavailable"}>
            <SettingsRow
              icon={<Icon name="lock-simple" size={20} />}
              title={<Trans>Encryption is not available on this server.</Trans>}
            />
          </Match>
          <Match when={e2ee().status() === "loading"}>
            <SettingsRow
              icon={<Icon name="lock-simple" size={20} />}
              title={<Trans>Checking…</Trans>}
            />
          </Match>
          <Match when={e2ee().status() === "off"}>
            <TurnOn />
          </Match>
          <Match
            when={
              e2ee().status() === "locked" || e2ee().status() === "unlocking"
            }
          >
            <SettingsRow
              icon={<Icon name="lock-simple" size={20} />}
              title={<Trans>Locked on this device</Trans>}
              description={
                <Trans>
                  Unlock with a passkey or your 12 recovery words to read and
                  write encrypted chats here.
                </Trans>
              }
              control={() => (
                <Button
                  size="sm"
                  variant="filled"
                  data-e2ee-unlock
                  isDisabled={e2ee().status() === "unlocking"}
                  onPress={() =>
                    openModal({ type: "e2ee_unlock", e2ee: e2ee() })
                  }
                >
                  <Trans>Unlock</Trans>
                </Button>
              )}
            />
            <Show
              when={startingOver()}
              fallback={
                <SettingsRow
                  icon={<Icon name="key" size={20} />}
                  title={<Trans>Lost your words and passkeys?</Trans>}
                  description={
                    <Trans>
                      Start again with new keys. Encrypted messages from before
                      can no longer be read, by anyone. Your chats stay, and new
                      messages are encrypted again.
                    </Trans>
                  }
                  control={() => (
                    <Button
                      size="sm"
                      variant="tonal"
                      data-e2ee-start-over
                      isDisabled={e2ee().status() === "unlocking"}
                      onPress={() => setStartingOver(true)}
                    >
                      <Trans>Start again</Trans>
                    </Button>
                  )}
                />
              }
            >
              <TurnOn startOver onDone={() => setStartingOver(false)} />
            </Show>
          </Match>
          <Match when={e2ee().status() === "elsewhere"}>
            <SettingsRow
              icon={<Icon name="lock-simple" size={20} />}
              title={
                <Trans>
                  Encryption is unlocked in another tab of this browser.
                </Trans>
              }
            />
          </Match>
          <Match when={e2ee().status() === "unlocked"}>
            <SettingsRow
              icon={<Icon name="lock-simple-open" size={20} />}
              title={<Trans>Unlocked on this device</Trans>}
              description={
                <Trans>
                  It locks by itself after 30 minutes without use, when you sign
                  out or close the tab.
                </Trans>
              }
              control={() => (
                <Button
                  size="sm"
                  variant="tonal"
                  data-e2ee-lock
                  onPress={() => e2ee().lock()}
                >
                  <Trans>Lock now</Trans>
                </Button>
              )}
            />
          </Match>
        </Switch>
      </SettingsSection>

      <Show when={e2ee().status() === "unlocked"}>
        <SettingsSection title={<Trans>Ways to unlock</Trans>}>
          <div ref={() => void loadPasskeys()} />
          <For each={passkeys()}>
            {(id, index) => (
              <SettingsRow
                icon={<Icon name="key" size={20} />}
                title={<Trans>Passkey {index() + 1}</Trans>}
                control={() => (
                  <Button
                    size="sm"
                    variant="tonal"
                    onPress={() =>
                      e2ee()
                        .removePasskey(id)
                        .then(loadPasskeys)
                        .catch(showError)
                    }
                  >
                    <Trans>Remove</Trans>
                  </Button>
                )}
              />
            )}
          </For>
          <Show when={passkeysAvailable()}>
            <SettingsRow
              icon={<Icon name="plus" size={20} />}
              title={<Trans>Add a passkey</Trans>}
              description={
                <Trans>
                  Unlock with your fingerprint, face or security key. Works only
                  with passkeys that support unlocking (PRF).
                </Trans>
              }
              navigational
              onClick={() =>
                e2ee()
                  .addPasskey(client().user!.username)
                  .then((ok) => {
                    if (!ok)
                      showError(
                        t`This passkey cannot unlock encryption. Try another one.`,
                      );
                    return loadPasskeys();
                  })
                  .catch(showError)
              }
            />
          </Show>
          <SettingsRow
            icon={<Icon name="key" size={20} />}
            title={<Trans>New recovery words</Trans>}
            description={
              <Trans>
                Your old words stop working once the new ones are made.
              </Trans>
            }
            navigational
            onClick={() =>
              e2ee().renewWords().then(setShownWords).catch(showError)
            }
          />
          <Show when={shownWords()}>
            {(words) => (
              <Pad gap="md">
                <WordGrid words={words()} />
                <div>
                  <Button variant="filled" onPress={() => setShownWords()}>
                    <Trans>I wrote them down</Trans>
                  </Button>
                </div>
              </Pad>
            )}
          </Show>
        </SettingsSection>
      </Show>
    </Column>
  );
}

/**
 * Switching encryption on: the words, a check of three of them, a passkey
 */
function TurnOn(props: { startOver?: boolean; onDone?: () => void }) {
  const client = useClient();
  const { t } = useLingui();
  const { showError } = useModals();
  const e2ee = () => e2eeOf(client());
  const [step, setStep] = createSignal<"start" | "words" | "check">("start");
  const [words, setWords] = createSignal<string[]>([]);
  const [positions, setPositions] = createSignal<number[]>([]);
  const [answers, setAnswers] = createSignal<string[]>([]);
  const [passkey, setPasskey] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [wrong, setWrong] = createSignal(false);

  async function begin() {
    setBusy(true);
    try {
      const made = await e2ee().beginSetup();
      setWords(made.split(" "));
      setPositions(
        confirmPositions(crypto.getRandomValues(new Uint32Array(3))),
      );
      setAnswers(["", "", ""]);
      setStep("words");
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    const ok = positions().every(
      (position, i) => answers()[i]?.trim().toLowerCase() === words()[position],
    );
    setWrong(!ok);
    if (!ok) return;
    setBusy(true);
    try {
      await e2ee().finishSetup(props.startOver);
      setWords([]);
      props.onDone?.();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  // starting again: straight to the new words
  onMount(() => {
    if (props.startOver) void begin();
  });

  return (
    <Switch>
      <Match when={step() === "start" && !props.startOver}>
        <SettingsRow
          icon={<Icon name="lock-simple" size={20} />}
          title={<Trans>Turn on encryption</Trans>}
          description={
            <Trans>
              New direct messages and groups with people who turned it on too
              are encrypted. You get 12 recovery words: with them you unlock on
              a new device. Without them and without a passkey, encrypted
              messages cannot be recovered, not even by Zrzur.
            </Trans>
          }
          control={() => (
            <Button
              size="sm"
              variant="filled"
              data-e2ee-turn-on
              isDisabled={busy()}
              onPress={begin}
            >
              <Trans>Turn on</Trans>
            </Button>
          )}
        />
      </Match>
      <Match when={step() === "words"}>
        <Pad gap="md">
          <Text class="body" size="medium">
            <Trans>
              Write these 12 words down, in order, and keep them somewhere safe.
              Anyone with them can read your encrypted messages.
            </Trans>
          </Text>
          <WordGrid words={words().join(" ")} />
          <Show when={passkeysAvailable()}>
            <Row gap="md" align>
              <Button
                variant="tonal"
                isDisabled={busy() || passkey()}
                onPress={() =>
                  e2ee()
                    .addPasskey(client().user!.username)
                    .then((ok) =>
                      ok
                        ? setPasskey(true)
                        : showError(
                            t`This passkey cannot unlock encryption. Try another one.`,
                          ),
                    )
                    .catch(showError)
                }
              >
                <Show
                  when={passkey()}
                  fallback={<Trans>Also add a passkey</Trans>}
                >
                  <Trans>Passkey added</Trans>
                </Show>
              </Button>
            </Row>
          </Show>
          <Row gap="md">
            <Button
              variant="filled"
              data-e2ee-words-next
              onPress={() => setStep("check")}
            >
              <Trans>I wrote them down</Trans>
            </Button>
            <Button
              variant="text"
              onPress={() => {
                e2ee().cancelSetup();
                setWords([]);
                setStep("start");
                props.onDone?.();
              }}
            >
              <Trans>Cancel</Trans>
            </Button>
          </Row>
        </Pad>
      </Match>
      <Match when={step() === "check"}>
        <Pad gap="md">
          <Text class="body" size="medium">
            <Trans>Type these words from your list to check them.</Trans>
          </Text>
          <For each={positions()}>
            {(position, i) => (
              <label dir="ltr">
                <Text class="label" size="medium">
                  <Trans>Word {position + 1}</Trans>
                </Text>
                <WordInput
                  dir="ltr"
                  lang="en"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck={false}
                  data-e2ee-check={position}
                  value={answers()[i()]}
                  onInput={(event) => {
                    const next = [...answers()];
                    next[i()] = event.currentTarget.value;
                    setAnswers(next);
                  }}
                />
              </label>
            )}
          </For>
          <Show when={wrong()}>
            <div role="alert">
              <Text class="body" size="small">
                <span style={{ color: "var(--md-sys-color-error)" }}>
                  <Trans>A word does not match. Check your list.</Trans>
                </span>
              </Text>
            </div>
          </Show>
          <Row gap="md">
            <Button
              variant="filled"
              data-e2ee-finish
              isDisabled={busy()}
              onPress={finish}
            >
              <Show
                when={props.startOver}
                fallback={<Trans>Turn on encryption</Trans>}
              >
                <Trans>Start again</Trans>
              </Show>
            </Button>
            <Button variant="text" onPress={() => setStep("words")}>
              <Trans>Back</Trans>
            </Button>
          </Row>
        </Pad>
      </Match>
    </Switch>
  );
}

/** The 12 words, numbered, always left to right (they are English words) */
function WordGrid(props: { words: string }) {
  return (
    <Grid dir="ltr" lang="en" data-e2ee-words>
      <For each={props.words.split(" ")}>
        {(word, i) => (
          <li>
            <span aria-hidden="true">{i() + 1}.</span> <b>{word}</b>
          </li>
        )}
      </For>
    </Grid>
  );
}

/** Steps shown inside a settings section, with the rows' inner spacing */
const Pad = styled(Column, {
  base: { padding: "14px 16px" },
});

const Grid = styled("ol", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "8px 16px",
    margin: 0,
    padding: "14px 16px",
    listStyle: "none",
    fontFamily: "var(--fonts-monospace)",
    fontSize: "14px",
    borderRadius: "var(--borderRadius-md)",
    background: "var(--md-sys-color-surface-container)",
    userSelect: "text",
    "& span": { color: "var(--md-sys-color-outline)" },
  },
});

const WordInput = styled("input", {
  base: {
    display: "block",
    width: "100%",
    maxWidth: "280px",
    marginTop: "4px",
    padding: "8px 10px",
    fontFamily: "var(--fonts-monospace)",
    borderRadius: "var(--borderRadius-md)",
    border: "1px solid var(--md-sys-color-outline-variant)",
    background: "var(--md-sys-color-surface-container-low)",
    color: "var(--md-sys-color-on-surface)",
  },
});
