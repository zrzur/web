import { Show, createSignal, untrack } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { useState } from "@revolt/state";
import {
  ENTRY_NOTE_MAX,
  ENTRY_TITLE_MAX,
  newEntryId,
} from "@revolt/state/stores/Calendar";
import {
  Column,
  DateTimeField,
  Dialog,
  DialogProps,
  TextField,
} from "@revolt/ui";

import { Modals } from "../types";

/** A new entry starts at the next whole hour of the chosen day */
function startFor(day?: Date) {
  const now = new Date();
  const start = new Date(day ?? now);
  start.setHours(now.getHours() + 1, 0, 0, 0);
  return start;
}

/**
 * Add something of your own to your calendar, or change or remove it: a
 * title, when it starts, when it ends and a note. Kept with your account,
 * seen by nobody else.
 */
export function CalendarEntryModal(
  props: DialogProps & Modals & { type: "calendar_entry" },
) {
  const { t } = useLingui();
  const state = useState();
  const existing = untrack(() =>
    props.id ? state.calendar.entry(props.id) : undefined,
  );
  const [title, setTitle] = createSignal(existing?.title ?? "");
  const [starts, setStarts] = createSignal<Date>(
    existing ? new Date(existing.starts_at) : startFor(props.day),
  );
  const [ends, setEnds] = createSignal<Date | undefined>(
    existing?.ends_at ? new Date(existing.ends_at) : undefined,
  );
  const [note, setNote] = createSignal(existing?.note ?? "");
  const [tried, setTried] = createSignal(false);

  const titleMissing = () => !title().trim();
  const endTooEarly = () => !!ends() && ends()!.getTime() <= starts().getTime();

  function save() {
    setTried(true);
    if (titleMissing() || endTooEarly()) return false;
    const saved = state.calendar.saveEntry(props.id ?? newEntryId(), {
      title: title(),
      starts_at: starts().toISOString(),
      ends_at: ends()?.toISOString(),
      note: note(),
    });
    if (!saved) return false;
    props.onClose();
    return true;
  }

  return (
    <Dialog
      tone="edit"
      iconName="note-pencil"
      show={props.show}
      onClose={props.onClose}
      title={
        props.id && existing ? (
          <Trans>Your calendar entry</Trans>
        ) : (
          <Trans>Add to your calendar</Trans>
        )
      }
      actions={[
        { text: <Trans>Cancel</Trans> },
        ...(props.id && existing
          ? [
              {
                icon: "trash" as const,
                text: <Trans>Remove</Trans>,
                variant: "destructive" as const,
                onClick: () => {
                  state.calendar.removeEntry(props.id!);
                },
              },
            ]
          : []),
        {
          text: <Trans>Save</Trans>,
          onClick: () => save(),
        },
      ]}
    >
      <form
        data-testid="calendar-entry-form"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Column>
          <TextField
            label={t`What`}
            value={title()}
            maxlength={ENTRY_TITLE_MAX}
            counter
            required
            autoFocus
            placeholder={t`Dentist, a match with friends, a birthday…`}
            error={tried() && titleMissing() ? t`Give it a name.` : undefined}
            onInput={(event) => setTitle(event.currentTarget.value)}
            data-testid="calendar-entry-title"
          />
          <DateTimeField
            label={t`Starts`}
            value={starts()}
            testId="calendar-entry-starts"
            onChange={(value) => {
              // an end keeps its length when the start moves
              const length = ends()
                ? ends()!.getTime() - starts().getTime()
                : undefined;
              setStarts(value);
              if (length !== undefined && length > 0)
                setEnds(new Date(value.getTime() + length));
            }}
          />
          <Show
            when={ends()}
            fallback={
              <button
                type="button"
                data-testid="calendar-entry-add-end"
                style={{
                  "align-self": "flex-start",
                  background: "none",
                  border: "none",
                  padding: 0,
                  font: "inherit",
                  "font-weight": 600,
                  color: "var(--z-link, var(--z-accent))",
                  cursor: "pointer",
                }}
                onClick={() =>
                  setEnds(new Date(starts().getTime() + 60 * 60 * 1000))
                }
              >
                <Trans>Add an end time</Trans>
              </button>
            }
          >
            <DateTimeField
              label={t`Ends`}
              value={ends()}
              min={starts()}
              testId="calendar-entry-ends"
              error={
                tried() && endTooEarly()
                  ? t`It has to end after it starts.`
                  : false
              }
              onChange={setEnds}
            />
          </Show>
          <TextField
            label={t`Note (optional)`}
            value={note()}
            autosize
            min-rows={2}
            max-rows={6}
            maxlength={ENTRY_NOTE_MAX}
            counter
            onInput={(event) => setNote(event.currentTarget.value)}
            data-testid="calendar-entry-note"
          />
          <small
            style={{ color: "var(--z-fg-secondary)", "font-size": "12px" }}
          >
            <Trans>Only you see what you add here.</Trans>
          </small>
        </Column>
      </form>
    </Dialog>
  );
}
