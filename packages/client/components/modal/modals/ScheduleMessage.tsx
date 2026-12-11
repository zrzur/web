import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  presetTimes,
  suggestedCustomTime,
} from "@revolt/app/interface/saved/savedModel";
import { scheduleProblem } from "@revolt/app/interface/scheduled/scheduledModel";
import {
  editScheduled,
  scheduleMaxDays,
  scheduleMessage,
} from "@revolt/app/interface/scheduled/scheduledStore";
import { takeSilentPrefix } from "@revolt/app/interface/scheduled/silent";
import { useClient } from "@revolt/client";
import { timeLocale, useTime } from "@revolt/i18n";
import { TranslatedError } from "@revolt/i18n/errors";
import { useState } from "@revolt/state";
import {
  Checkbox,
  DateTimeField,
  Dialog,
  DialogProps,
  useSnackbar,
} from "@revolt/ui";
import { hour12From } from "@revolt/ui/components/design/dateTime";
import { Icon } from "@revolt/ui/icons/Icon";

import { Modals } from "../types";

/**
 * "Schedule message": the composer's text goes out later. The same ready
 * times as "Remind me" (without "in 20 minutes" being special) and one the
 * person picks, on their own clock. Editing a scheduled message changes its
 * text, time and the silent choice in the same window.
 *
 * Schedule message
 * "words of the message…"            (or a text box when editing)
 * [ In 1 hour                  15:10 ]
 * [ Tonight                    20:00 ]
 * [ Tomorrow morning   Fri 09:00     ]
 * [ Pick a time                    v ]
 * [x] Send silently
 *                 [Cancel] [Schedule]
 */
export function ScheduleMessageModal(
  props: DialogProps & Modals & { type: "schedule_message" },
) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const dayjs = useTime();
  const snackbar = useSnackbar();

  const now = new Date();
  // "@silent" typed at the start counts as the choice, and is not sent
  const typed = takeSilentPrefix(props.scheduled?.content ?? props.content);
  const presets = presetTimes(now).filter((item) => item.preset !== "20m");
  const [custom, setCustom] = createSignal(!!props.scheduled);
  const [at, setAt] = createSignal<Date>(
    props.scheduled
      ? new Date(Math.max(props.scheduled.send_at, now.getTime() + 5 * 60_000))
      : suggestedCustomTime(now),
  );
  const [text, setText] = createSignal(typed.content);
  const [silent, setSilent] = createSignal(
    props.scheduled?.silent ?? (!!props.silent || typed.silent),
  );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [problem, setProblem] = createSignal<string>();

  const hour12 = () => hour12From(timeLocale()[1].formats?.LT);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const names: Record<string, () => string> = {
    "1h": () => t`In 1 hour`,
    tonight: () => t`Tonight`,
    morning: () => t`Tomorrow morning`,
  };
  const shown = (time: Date) =>
    time.toDateString() === now.toDateString()
      ? dayjs(time).format("LT")
      : dayjs(time).format("ddd LT");

  const set = async (time: Date) => {
    if (busy()) throw new Error("busy");
    const wrong = scheduleProblem(time, new Date(), scheduleMaxDays());
    if (wrong) {
      setProblem(
        wrong === "past"
          ? t`Pick a time at least a minute ahead.`
          : t`Pick a time within the next ${scheduleMaxDays()} days.`,
      );
      throw new Error(wrong);
    }
    if (!text().trim()) {
      setProblem(t`Write a message first.`);
      throw new Error("empty");
    }
    setProblem(undefined);
    setError(undefined);
    setBusy(true);
    try {
      if (props.scheduled) {
        await editScheduled(client(), props.scheduled._id, {
          content: text(),
          send_at: time.getTime(),
          silent: silent(),
        });
      } else {
        await scheduleMessage(client(), {
          channel: props.channel.id,
          content: text(),
          send_at: time.getTime(),
          silent: silent(),
          replies: props.replies?.length ? props.replies : undefined,
        });
        // the text is on its way later: the box is empty again
        state.draft.setDraft(props.channel.id, {
          content: "",
          replies: [],
          silent: false,
        });
        props.onScheduled?.();
      }
      snackbar.show({
        message: t`Message scheduled for ${dayjs(time).calendar()}.`,
      });
    } catch (failure) {
      setError(failure);
      throw failure;
    } finally {
      setBusy(false);
    }
  };

  const choose = (time: Date) =>
    void set(time)
      .then(() => props.onClose())
      .catch(() => {});

  return (
    <Dialog
      tone="info"
      iconName="clock"
      show={props.show}
      onClose={props.onClose}
      title={
        props.scheduled ? (
          <Trans>Edit scheduled message</Trans>
        ) : (
          <Trans>Schedule message</Trans>
        )
      }
      error={
        error() ? <TranslatedError error={error()} /> : (problem() ?? undefined)
      }
      actions={[
        // grey like every Cancel, also while it is the only button (the
        // times above are the actions until "Pick a time" adds Schedule)
        { text: <Trans>Cancel</Trans>, variant: "secondary" as const },
        ...(custom()
          ? [
              {
                text: props.scheduled ? (
                  <Trans>Save</Trans>
                ) : (
                  <Trans>Schedule message</Trans>
                ),
                onClick: () => set(at()),
                isLoading: busy(),
              },
            ]
          : []),
      ]}
      isDisabled={busy()}
    >
      <Fields data-testid="schedule-dialog">
        <Show
          when={props.scheduled}
          fallback={
            <Quote>
              <bdi>{text().slice(0, 280)}</bdi>
            </Quote>
          }
        >
          <TextBox
            aria-label={t`Message`}
            dir="auto"
            rows={3}
            value={text()}
            onInput={(event) => setText(event.currentTarget.value)}
            data-testid="schedule-text"
          />
        </Show>
        <Choices role="group" aria-label={t`When`}>
          <For each={presets}>
            {(item) => (
              <Choice
                type="button"
                data-preset={item.preset}
                disabled={busy()}
                onClick={() => choose(item.at)}
              >
                <span>
                  {item.preset === "morning" && item.sameDay
                    ? t`This morning`
                    : names[item.preset]()}
                </span>
                <time datetime={item.at.toISOString()}>{shown(item.at)}</time>
              </Choice>
            )}
          </For>
          <Choice
            type="button"
            data-preset="custom"
            aria-expanded={custom()}
            disabled={busy()}
            onClick={() => setCustom(!custom())}
          >
            <span>
              <Trans>Pick a time</Trans>
            </span>
            <Icon name={custom() ? "caret-up" : "caret-down"} size={16} />
          </Choice>
        </Choices>
        <Show when={custom()}>
          <DateTimeField
            label={t`Send at`}
            value={at()}
            min={new Date()}
            hour12={hour12()}
            helper={t`Your time zone: ${zone}`}
            testId="schedule-custom"
            onChange={(value) => {
              setAt(value);
              setProblem(undefined);
            }}
          />
        </Show>
        <Checkbox
          checked={silent()}
          onChange={(event) => setSilent(event.currentTarget.checked)}
        >
          <Trans>Send silently</Trans>
        </Checkbox>
      </Fields>
    </Dialog>
  );
}

const Fields = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px" },
});

const Quote = styled("p", {
  base: {
    margin: 0,
    paddingInlineStart: "12px",
    borderInlineStart: "2px solid var(--z-border-strong)",
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    lineClamp: 3,
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
  },
});

const TextBox = styled("textarea", {
  base: {
    width: "100%",
    resize: "vertical",
    minHeight: "72px",
    padding: "8px 12px",
    border: "var(--z-box-border)",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-primary)",
    font: "inherit",
    fontSize: "15px",
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

const Choices = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Choice = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    width: "100%",
    minHeight: "44px",
    padding: "8px 12px",
    border: "var(--z-box-border)",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-primary)",
    font: "inherit",
    fontSize: "15px",
    textAlign: "start",
    cursor: "pointer",
    "--z-icon-color": "var(--z-icon-neutral)",
    "& time": {
      flexShrink: 0,
      fontSize: "13px",
      color: "var(--z-fg-muted)",
    },
    _hover: { background: "var(--z-card-bg-hover)" },
    _active: { background: "var(--z-nav-selected)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    _disabled: { opacity: 0.6, cursor: "default" },
  },
});
