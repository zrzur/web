import { Match, Switch, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { User } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";

import { ProfileSection } from "./ProfileCard";
import {
  MAX_NOTE,
  loadNote,
  localNoteKey,
  readLocalNote,
  saveNote,
  writeLocalNote,
} from "./profileNoteSync";

/** Pause in typing before the note is saved, in ms */
const SAVE_AFTER_MS = 700;

const storage = () => {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
};

/**
 * A note about someone, for your eyes only. It is kept with your account, so
 * it is the same on every device (`profileNoteSync.ts`); a note written in
 * this browser before that moves to the account the first time the profile
 * opens. On a server without notes it stays in this browser, as the line
 * under the field then says.
 */
export function ProfileNote(props: { user: User }) {
  const { t } = useLingui();
  const client = useClient();

  const me = () => client().user?.id;
  const key = () => localNoteKey(me(), props.user.id);

  // the browser's copy while the account's note loads
  const [value, setValue] = createSignal(readLocalNote(storage(), key()));
  const [loaded, setLoaded] = createSignal(false);
  const [synced, setSynced] = createSignal(true);
  const [failed, setFailed] = createSignal(false);

  let timer: ReturnType<typeof setTimeout> | undefined;
  /** what the account has, to skip saving the same text twice */
  let saved = "";

  onMount(async () => {
    const answer = await loadNote(client().api, storage(), me(), props.user.id);
    saved = answer.note;
    setSynced(answer.synced);
    setValue(answer.note);
    setLoaded(true);
  });

  async function flush() {
    clearTimeout(timer);
    timer = undefined;
    const text = value();
    if (!synced() || text.trim() === saved.trim()) return;
    try {
      saved = await saveNote(client().api, props.user.id, text);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  function write(text: string) {
    setValue(text);
    if (!synced()) {
      writeLocalNote(storage(), key(), text);
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), SAVE_AFTER_MS);
  }

  // closing the profile saves what was typed last
  onCleanup(() => {
    if (timer) void flush();
  });

  return (
    <ProfileSection title={<Trans>Note</Trans>}>
      <Field
        rows={2}
        maxLength={MAX_NOTE}
        value={value()}
        readOnly={!loaded()}
        aria-label={t`Note`}
        aria-busy={!loaded()}
        placeholder={t`Add a note`}
        dir="auto"
        onInput={(e) => write(e.currentTarget.value)}
        onBlur={() => void flush()}
      />
      <Hint role={failed() ? "alert" : undefined}>
        <Switch
          fallback={
            <Trans>
              Only you can see this. It is kept with your account, on all your
              devices.
            </Trans>
          }
        >
          <Match when={failed()}>
            <Trans>The note could not be saved. Try again in a moment.</Trans>
          </Match>
          <Match when={!synced()}>
            <Trans>Only you can see this. It stays on this device.</Trans>
          </Match>
        </Switch>
      </Hint>
    </ProfileSection>
  );
}

const Field = styled("textarea", {
  base: {
    display: "block",
    width: "100%",
    minHeight: "64px",
    paddingBlock: "8px",
    paddingInline: "12px",
    resize: "vertical",
    borderRadius: "var(--z-radius, 10px)",
    border: "1px solid var(--profile-line, var(--z-border-subtle))",
    background: "var(--profile-chip, var(--z-bg-input))",
    font: "inherit",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--profile-ink, var(--z-fg-primary))",
    outline: "none",
    "&::placeholder": { color: "var(--profile-ink-2, var(--z-fg-muted))" },
    _focusVisible: { borderColor: "var(--z-focus)" },
    // a phone zooms the page into anything smaller
    _phone: { fontSize: "16px" },
  },
});

const Hint = styled("p", {
  base: {
    margin: 0,
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--profile-ink-2, var(--z-fg-muted))",
    "&[role=alert]": { color: "var(--z-danger, var(--z-fg-secondary))" },
  },
});
