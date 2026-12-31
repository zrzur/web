import { createFormControl, createFormGroup } from "solid-forms";
import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createResource,
  createSignal,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { type API, File as StoatFile } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { timeLocale } from "@revolt/i18n";
import { TranslatedError } from "@revolt/i18n/errors";
import { useInstance } from "@revolt/instance";
import { useNavigate } from "@revolt/routing";
import { ALLOWED_IMAGE_TYPES } from "@revolt/state";
import {
  Button,
  Checkbox,
  DateTimeField,
  Dialog,
  DialogProps,
  FloatingSelect,
  Form2,
  MenuItem,
  SettingsChoices,
  SettingsFormPanel,
  SettingsRow,
  SettingsSection,
  StepChoices,
  StepsLine,
  TextField,
  Toggle,
} from "@revolt/ui";
import { hour12From, roundUp } from "@revolt/ui/components/design/dateTime";
import { Icon } from "@revolt/ui/icons/Icon";

import { DateMark } from "../../../src/interface/events/dateMark";
import {
  type CoverKind,
  COVER_KINDS,
  DrawnCover,
  coverFile,
} from "../../../src/interface/events/eventCovers";
import { eventDay } from "../../../src/interface/events/eventFormat";
import {
  DEFAULT_REMINDERS,
  MAX_REMINDERS,
  REMINDER_CHOICES,
  reminderSpan,
} from "../../../src/interface/events/eventLinks";
import {
  type EventTemplate,
  EVENT_TEMPLATES,
} from "../../../src/interface/events/eventTemplates";
import { MemberPicker } from "../../../src/interface/events/MemberPicker";
import { settled } from "../../../src/interface/events/settled";

import { useModals } from "..";
import { Modals } from "../types";

import { cropProcess } from "./CropProcess";

type PlaceKind = API.ServerEventPlace["type"];
type Repeat = API.ServerEventRepeat | "None";
type Visibility = API.ServerEventVisibility;
type AttendeeList = API.ServerEventAttendeeList;

/** Invited people and helpers an event can have at most (the server's limits) */
const MAX_INVITED = 200;
const MAX_HELPERS = 10;

/** Seats an event can have at most (the server decides; this is the field) */
const MAX_SEATS = 10000;

/** How far ahead an event can start (the server's MAX_DAYS_AHEAD) */
const MAX_DAYS_AHEAD = 365;

/** Problems found before anything is sent, in plain words (the server's checks) */
export function eventTimeProblem(
  start: Date | undefined,
  end: Date | undefined,
  now: Date,
  startChanged: boolean,
):
  | "start-missing"
  | "start-past"
  | "start-far"
  | "end-before"
  | "end-long"
  | "end-past"
  | undefined {
  if (!start) return "start-missing";
  if (startChanged && start.getTime() < now.getTime() - 5 * 60_000)
    return "start-past";
  if (
    startChanged &&
    start.getTime() > now.getTime() + MAX_DAYS_AHEAD * 24 * 60 * 60_000
  )
    return "start-far";
  if (end && end.getTime() <= start.getTime()) return "end-before";
  if (end && end.getTime() - start.getTime() > 31 * 24 * 60 * 60_000)
    return "end-long";
  if (end && end.getTime() <= now.getTime()) return "end-past";
  return undefined;
}

/**
 * A place may be any text, but a link only http or https, as the server
 * checks it: "Room 5: second floor" is text, "javascript:…" is refused
 */
export function locationIsSafe(location: string): boolean {
  const lower = location.trim().toLowerCase();
  const colon = lower.indexOf(":");
  if (colon < 0) return true;
  const scheme = lower.slice(0, colon);
  const rest = lower.slice(colon + 1);
  if (!/^[a-z][a-z0-9+.-]*$/.test(scheme)) return true;
  if (scheme === "http" || scheme === "https") return true;
  const dangerous = [
    "javascript",
    "data",
    "vbscript",
    "file",
    "blob",
    "about",
    "intent",
  ].includes(scheme);
  return !(dangerous || rest.startsWith("//") || !rest.startsWith(" "));
}

/** The last step: the review */
const LAST_STEP = 5;

/** The step where a problem is put right */
const PROBLEM_STEP: Record<string, number> = {
  location: 0,
  place: 0,
  title: 1,
  "start-missing": 2,
  "start-past": 2,
  "start-far": 2,
  "end-past": 2,
  "end-before": 2,
  "end-long": 2,
  roles: 3,
  invited: 3,
  seats: 4,
};

/**
 * Schedule a server event, or change one: title, description, when, where
 * (a voice or text channel of the server, or somewhere else), repeat and
 * cover. Mistakes show in this dialog, in plain words, without losing
 * anything typed.
 */
export function ServerEventEditorModal(
  props: DialogProps & Modals & { type: "server_event" },
) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const [error, setError] = createSignal<unknown>();
  const [problem, setProblem] = createSignal<string>();
  const hour12 = () => hour12From(timeLocale()[1].formats?.LT);

  /* eslint-disable solid/reactivity */
  const existing = props.event;
  const initialStart = existing
    ? new Date(existing.starts_at)
    : roundUp(new Date(Date.now() + 60 * 60_000), 30);
  const [start, setStart] = createSignal<Date | undefined>(initialStart);
  const [hasEnd, setHasEnd] = createSignal(!!existing?.ends_at || !existing);
  const [end, setEnd] = createSignal<Date | undefined>(
    existing?.ends_at
      ? new Date(existing.ends_at)
      : new Date(initialStart.getTime() + 2 * 60 * 60_000),
  );
  const [kind, setKind] = createSignal<PlaceKind>(
    existing?.place.type ?? "Voice",
  );
  const [channel, setChannel] = createSignal<string>(
    existing && existing.place.type !== "External"
      ? existing.place.channel
      : "",
  );
  const [repeat, setRepeat] = createSignal<Repeat>(existing?.repeat ?? "None");
  // the invited people reach only organisers, and not over the gateway: an
  // event whose list did not come with it keeps who sees it as it is
  const invitedOnly =
    existing?.visibility === "Invited" && existing.invited == null;
  const [visibility, setVisibility] = createSignal<Visibility>(
    existing?.visibility ?? "Place",
  );
  const [invited, setInvited] = createSignal<string[]>(existing?.invited ?? []);
  const [helpers, setHelpers] = createSignal<string[]>(
    existing?.co_organisers ?? [],
  );
  // a role deleted since is no longer offered, and is not sent back
  const [roles, setRoles] = createSignal<string[]>(
    (existing?.visible_roles ?? []).filter((id) =>
      props.server.orderedRoles.some((role) => role.id === id),
    ),
  );
  // only a manager of the server's events chooses helpers (the server
  // refuses the list from anyone else, a helper included)
  const canManage = () => props.server.havePermission("ManageEvents");
  const [limited, setLimited] = createSignal(existing?.capacity != null);
  const [seats, setSeats] = createSignal(String(existing?.capacity ?? 20));
  const [waitlist, setWaitlist] = createSignal(existing?.waitlist !== false);
  const [attendeeList, setAttendeeList] = createSignal<AttendeeList>(
    existing?.attendee_list ?? "Organisers",
  );
  // a ready cover, drawn here and uploaded like a picture when saved
  // a new event reminds a day and a quarter of an hour before
  const [reminders, setReminders] = createSignal<number[]>(
    existing ? (existing.reminders ?? []) : DEFAULT_REMINDERS,
  );
  const [readyCover, setReadyCover] = createSignal<CoverKind>();
  const [template, setTemplate] = createSignal("blank");
  // the words of the ready starts, in the person's language
  const templateText = (id: EventTemplate["id"]): [string, string] => {
    switch (id) {
      case "game-night":
        return [
          t`Game night`,
          t`We play together in voice. Bring a game you like, or join the one that is running.`,
        ];
      case "tournament":
        return [
          t`Tournament`,
          t`Sign up with Going to take a place. The rules and the brackets come before the start.`,
        ];
      case "watch-party":
        return [
          t`Watch party`,
          t`We watch together and talk about it in voice. Come a few minutes early.`,
        ];
      case "questions":
        return [
          t`Questions and answers`,
          t`Ask anything. Write your questions in the channel before the start.`,
        ];
      case "hangout":
        return [t`Voice hangout`, t`No plan. Drop in and talk.`];
    }
  };
  /** Fill the form from a ready start; the person changes what they like */
  function useTemplate(id: string) {
    const before = EVENT_TEMPLATES.find((entry) => entry.id === template());
    const [oldTitle, oldDescription] = before
      ? templateText(before.id)
      : ["", ""];
    setTemplate(id);
    const chosen = EVENT_TEMPLATES.find((entry) => entry.id === id);
    const [title, description] = chosen ? templateText(chosen.id) : ["", ""];
    // the words change only where they are still the ready ones (or empty):
    // what the person wrote stays
    const untouched = (value: string, ready: string) =>
      !value.trim() || value === ready;
    if (untouched(group.controls.title.value, oldTitle))
      group.controls.title.setValue(title);
    if (untouched(group.controls.description.value, oldDescription))
      group.controls.description.setValue(description);
    if (!chosen) return;
    changeKind(chosen.place);
    setRepeat(chosen.repeat ?? "None");
    setHasEnd(true);
    const from = start() ?? initialStart;
    setEnd(new Date(from.getTime() + chosen.hours * 60 * 60_000));
    setLimited(chosen.seats !== undefined);
    if (chosen.seats !== undefined) setSeats(String(chosen.seats));
  }
  const group = createFormGroup({
    title: createFormControl(existing?.title ?? "", { required: true }),
    description: createFormControl(existing?.description ?? ""),
    location: createFormControl(
      existing?.place.type === "External" ? existing.place.location : "",
    ),
    cover: createFormControl<string | File[] | null>(
      existing?.cover
        ? (new StoatFile(client(), existing.cover).createFileURL() ?? null)
        : null,
    ),
  });
  /* eslint-enable solid/reactivity */

  const channels = () =>
    props.server.channels.filter(
      (entry) =>
        entry.havePermission("ViewChannel") &&
        (kind() === "Voice" ? entry.isVoice : !entry.isVoice),
    );

  /** Another kind of place starts again from that kind's first channel */
  // a new event starts with no place chosen
  const [placed, setPlaced] = createSignal(!!existing);

  function changeKind(next: PlaceKind) {
    setPlaced(true);
    if (next !== kind()) setChannel("");
    setKind(next);
  }

  // the first channel of the kind, until one is picked; an event's own
  // channel that was deleted or hidden since is not swapped for another in
  // silence: the person is asked to choose
  const chosenChannel = () => {
    if (channels().some((entry) => entry.id === channel())) return channel();
    return channel() ? "" : (channels()[0]?.id ?? "");
  };

  const place = (): API.ServerEventPlace | undefined => {
    if (!placed()) return undefined;
    if (kind() === "External") {
      const location = group.controls.location.value.trim();
      return location ? { type: "External", location } : undefined;
    }
    const id = chosenChannel();
    return id ? { type: kind() as "Voice" | "Text", channel: id } : undefined;
  };

  const problemText = (code?: string) => {
    switch (code) {
      case "start-missing":
        return t`Choose when it starts.`;
      case "start-past":
        return t`The start time has passed. Choose a later time.`;
      case "start-far":
        return t`An event can start up to a year from now.`;
      case "end-past":
        return t`The end time has passed. Choose a later time.`;
      case "title":
        return t`Write a title.`;
      case "location":
        return t`A link here starts with http:// or https://.`;
      case "end-before":
        return t`The end must be after the start.`;
      case "end-long":
        return t`An event can last up to 31 days.`;
      case "place":
        return t`Choose where it takes place.`;
      case "roles":
        return t`Choose at least one role that sees this event.`;
      case "invited":
        return t`Choose at least one person to invite.`;
      case "seats":
        return t`The seat limit is a number from 1 to ${MAX_SEATS}.`;
    }
  };

  // one press, one event: further presses (and Enter) wait for the answer
  const [saving, setSaving] = createSignal(false);

  async function onSubmit(draft = false) {
    if (saving()) return;
    setSaving(true);
    try {
      await save(draft);
    } finally {
      setSaving(false);
    }
  }

  // the typed address is asked about once typing pauses, not at every key
  const [quietLocation, setQuietLocation] = createSignal(
    group.controls.location.value.trim(),
  );
  createEffect(() => {
    const typed = group.controls.location.value.trim();
    const timer = setTimeout(() => setQuietLocation(typed), 500);
    onCleanup(() => clearTimeout(timer));
  });

  // other events of the server at this time and place: a warning, no block
  const [clashes] = createResource(
    () => {
      const startsAt = start();
      const where =
        kind() === "External"
          ? quietLocation()
            ? { type: "External" as const, location: quietLocation() }
            : undefined
          : place();
      if (!startsAt || !where) return undefined;
      return {
        starts_at: startsAt.toISOString(),
        ends_at: hasEnd() ? end()?.toISOString() : undefined,
        channel: where.type === "External" ? undefined : where.channel,
        location: where.type === "External" ? where.location : undefined,
        exclude: existing?._id,
      };
    },
    async (query) => {
      try {
        return await client().serverEvents.fetchClashes(props.server.id, query);
      } catch {
        // the warning is a help, never a reason to stop
        return [];
      }
    },
  );
  const clashNames = () =>
    (settled(clashes) ?? [])
      .slice(0, 3)
      .map((event) => event.title)
      .join(", ");

  const seatCount = () => {
    const count = Number(seats());
    return Number.isInteger(count) && count >= 1 && count <= MAX_SEATS
      ? count
      : undefined;
  };

  /** What is missing or wrong, in the order of the steps */
  function problems(): string[] {
    const startsAt = start();
    const found: (string | undefined)[] = [
      kind() === "External" && !locationIsSafe(group.controls.location.value)
        ? "location"
        : undefined,
      place() ? undefined : "place",
      group.controls.title.value.trim() ? undefined : "title",
      eventTimeProblem(
        startsAt,
        hasEnd() ? end() : undefined,
        new Date(),
        !existing ||
          startsAt?.toISOString() !==
            new Date(existing.starts_at).toISOString(),
      ),
      !invitedOnly && visibility() === "Roles" && !roles().length
        ? "roles"
        : undefined,
      !invitedOnly && visibility() === "Invited" && !invited().length
        ? "invited"
        : undefined,
      limited() && seatCount() === undefined ? "seats" : undefined,
    ];
    return found.filter((code): code is string => !!code);
  }

  // the steps of the desktop app: the place, what it is about, when, who
  // sees it, seats and reminders, and the review. An event that exists can
  // be opened at any of them.
  const [step, setStep] = createSignal(0);
  const [reached, setReached] = createSignal(existing ? LAST_STEP : 0);
  let form!: HTMLFormElement;
  function go(to: number) {
    setStep(to);
    setReached((before) => Math.max(before, to));
    setProblem(undefined);
    form?.closest("[data-dialog-body]")?.scrollTo({ top: 0 });
  }
  function next() {
    const missing = problems().find((code) => PROBLEM_STEP[code] === step());
    if (missing) setProblem(missing);
    else go(step() + 1);
  }

  async function save(draft: boolean) {
    setError(undefined);
    const startsAt = start();
    const endsAt = hasEnd() ? end() : undefined;
    const missing = problems()[0];
    if (missing) {
      go(PROBLEM_STEP[missing] ?? step());
      setProblem(missing);
      return;
    }
    const where = place()!;
    setProblem(undefined);

    try {
      let cover: string | undefined;
      const coverValue = group.controls.cover.value;
      const ready = readyCover();
      if (ready) {
        cover = await client().uploadFile(
          "banners",
          await coverFile(ready),
          instance.mediaUrl,
        );
      } else if (Array.isArray(coverValue) && coverValue.length) {
        cover = await client().uploadFile(
          "banners",
          coverValue[0],
          instance.mediaUrl,
        );
      }
      const title = group.controls.title.value.trim();
      const description = group.controls.description.value.trim();
      const repeatValue =
        repeat() === "None" ? undefined : (repeat() as API.ServerEventRepeat);

      if (existing) {
        const remove: API.FieldsServerEvent[] = [];
        const changes: API.DataEditServerEvent = {
          title,
          place: where,
          remove,
        };
        if (description) changes.description = description;
        else if (existing.description) remove.push("Description");
        // a draft moves too; only a running event keeps its start
        if (
          startsAt?.toISOString() !==
            new Date(existing.starts_at).toISOString() &&
          existing.status !== "Active"
        )
          changes.starts_at = startsAt!.toISOString();
        if (endsAt) changes.ends_at = endsAt.toISOString();
        else if (existing.ends_at) remove.push("EndsAt");
        if (repeatValue) changes.repeat = repeatValue;
        else if (existing.repeat) remove.push("Repeat");
        if (cover) changes.cover = cover;
        else if (!coverValue && existing.cover) remove.push("Cover");
        if (!invitedOnly) {
          changes.visibility = visibility();
          changes.visible_roles = visibility() === "Roles" ? roles() : [];
          changes.invited = visibility() === "Invited" ? invited() : [];
        }
        const before = existing.co_organisers ?? [];
        if (
          canManage() &&
          (helpers().length !== before.length ||
            helpers().some((id) => !before.includes(id)))
        )
          changes.co_organisers = helpers();
        changes.reminders = reminders();
        changes.attendee_list = attendeeList();
        if (limited()) {
          changes.capacity = seatCount();
          changes.waitlist = waitlist();
        } else if (existing.capacity != null) remove.push("Capacity");
        await client().serverEvents.edit(
          props.server.id,
          existing._id,
          changes,
        );
        props.onClose();
      } else {
        const created = await client().serverEvents.create(props.server.id, {
          title,
          description: description || undefined,
          starts_at: startsAt!.toISOString(),
          ends_at: endsAt?.toISOString(),
          place: where,
          repeat: repeatValue,
          cover,
          // repeats keep this wall-clock time where the event is planned
          time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          draft: draft || undefined,
          visibility: visibility(),
          visible_roles: visibility() === "Roles" ? roles() : undefined,
          invited: visibility() === "Invited" ? invited() : undefined,
          co_organisers:
            canManage() && helpers().length ? helpers() : undefined,
          attendee_list: attendeeList(),
          reminders: reminders(),
          capacity: limited() ? seatCount() : undefined,
          waitlist: limited() ? waitlist() : undefined,
        });
        props.onClose();
        navigate(`/server/${props.server.id}/events/${created._id}`);
      }
    } catch (failure) {
      setError(failure);
    }
  }

  // Enter: the next step, and the event itself only at the last one
  const submit = Form2.useSubmitHandler(group, () =>
    step() < LAST_STEP ? next() : onSubmit(),
  );

  // the cover: an own picture (cropped to 16:9) or a ready one, never both
  let coverInput: HTMLInputElement | undefined;
  const coverCrop = cropProcess({
    ratio: 16 / 9,
    ratioLabel: t`Cover`,
    openModal,
    allowModeToggle: false,
    dialogTitle: t`Crop cover image`,
    maxWidth: 1920,
    outputType: "image/webp",
    outputQuality: 0.9,
  });
  const [coverTooBig, setCoverTooBig] = createSignal(false);
  const [coverWrongType, setCoverWrongType] = createSignal(false);
  const coverLimit = () =>
    instance.limits().file_upload_size_limits["banners"] as number | undefined;
  function pickCover() {
    coverInput?.click();
  }
  function onCoverPicked(event: Event & { currentTarget: HTMLInputElement }) {
    const files = [...(event.currentTarget.files ?? [])];
    event.currentTarget.value = "";
    if (!files.length) return;
    setCoverTooBig(false);
    setCoverWrongType(false);
    if (!ALLOWED_IMAGE_TYPES.includes(files[0].type)) {
      setCoverWrongType(true);
      return;
    }
    coverCrop(
      files,
      (result) => {
        if (!result?.length) return;
        if (coverLimit() && result[0].size > coverLimit()!) {
          setCoverTooBig(true);
          return;
        }
        setReadyCover(undefined);
        group.controls.cover.setValue(result);
      },
      coverLimit(),
    );
  }
  function removeCover() {
    setReadyCover(undefined);
    group.controls.cover.setValue(null);
  }
  const ownCoverUrl = createMemo<string | undefined>((previous) => {
    if (previous?.startsWith("blob:")) URL.revokeObjectURL(previous);
    const value = group.controls.cover.value;
    if (typeof value === "string") return value;
    if (Array.isArray(value) && value.length)
      return URL.createObjectURL(value[0]);
    return undefined;
  });
  onCleanup(() => {
    const url = ownCoverUrl();
    if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
  });
  const hasCover = () => !!readyCover() || !!ownCoverUrl();

  // the row the event gets in the list, as it is typed
  const previewDay = () =>
    eventDay((start() ?? initialStart).toISOString(), i18n().locale ?? "en");
  const previewWhen = () =>
    new Intl.DateTimeFormat(i18n().locale ?? "en", {
      numberingSystem: "latn",
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: hour12(),
    }).format(start() ?? initialStart);
  const previewPlace = () => {
    if (kind() === "External")
      return group.controls.location.value.trim() || t`Somewhere else`;
    const id = chosenChannel();
    const name = props.server.channels.find((entry) => entry.id === id)?.name;
    return name ?? (kind() === "Voice" ? t`Voice channel` : t`Text channel`);
  };

  /** what the chosen place needs, right under it */
  const placeNeeds = () => (
    <Switch>
      <Match when={kind() === "External"}>
        <Form2.TextField
          maxlength={100}
          counter
          name="location"
          control={group.controls.location}
          label={t`Address or link`}
          data-testid="server-event-location"
        />
      </Match>
      <Match when={channels().length}>
        <FloatingSelect
          id="server-event-channel"
          label={kind() === "Voice" ? t`Voice channel` : t`Text channel`}
          value={chosenChannel()}
          onChange={(event) => setChannel(event.currentTarget.value)}
        >
          <For each={channels()}>
            {(entry) => <MenuItem value={entry.id}>{entry.name}</MenuItem>}
          </For>
        </FloatingSelect>
      </Match>
      <Match when={!channels().length}>
        <Hint>
          {kind() === "Voice" ? (
            <Trans>This server has no voice channel you can see.</Trans>
          ) : (
            <Trans>This server has no text channel you can see.</Trans>
          )}
        </Hint>
      </Match>
    </Switch>
  );

  return (
    <Dialog
      tone={existing ? "edit" : "create"}
      iconName="calendar"
      appearance="creation"
      showClose={false}
      show={props.show}
      onClose={props.onClose}
      steps={
        <StepsLine
          steps={[
            t`Location`,
            t`Event info`,
            t`Date and time`,
            t`Who sees it`,
            t`Seats and reminders`,
            t`Review`,
          ]}
          now={step()}
          reached={reached()}
          onStep={go}
        />
      }
      title={
        <Switch
          fallback={
            existing ? <Trans>Edit event</Trans> : <Trans>New event</Trans>
          }
        >
          <Match when={step() === 0}>
            <Trans>Where is your event?</Trans>
          </Match>
          <Match when={step() === 1}>
            <Trans>What's your event about?</Trans>
          </Match>
          <Match when={step() === 2}>
            <Trans>Date and time</Trans>
          </Match>
          <Match when={step() === 3}>
            <Trans>Who sees it</Trans>
          </Match>
          <Match when={step() === 4}>
            <Trans>Seats and reminders</Trans>
          </Match>
          <Match when={step() === LAST_STEP}>
            <Trans>Here's a preview of your event.</Trans>
          </Match>
        </Switch>
      }
      description={
        <Switch>
          <Match when={step() === 0}>
            <Trans>So no one gets lost on where to go.</Trans>
          </Match>
          <Match when={step() === 1}>
            <Trans>Fill out the details of your event.</Trans>
          </Match>
          <Match when={step() === LAST_STEP}>
            <Trans>This is how members will see it.</Trans>
          </Match>
        </Switch>
      }
      actions={[
        ...(step() > 0
          ? [
              {
                variant: "text" as const,
                placement: "start" as const,
                text: <Trans>Back</Trans>,
                onClick: (): false => {
                  go(step() - 1);
                  return false;
                },
              },
            ]
          : []),
        step() === LAST_STEP && !existing
          ? {
              variant: "secondary" as const,
              text: (
                <span data-testid="server-event-draft">
                  {/* short, so the three buttons share one row on a phone */}
                  <Trans context="event editor">Save draft</Trans>
                </span>
              ),
              onClick: (): false => {
                void onSubmit(true);
                return false;
              },
              isDisabled: saving(),
            }
          : { variant: "text" as const, text: <Trans>Cancel</Trans> },
        step() < LAST_STEP
          ? {
              text: (
                <span data-testid="server-event-next">
                  <Trans>Next</Trans>
                </span>
              ),
              onClick: (): false => {
                next();
                return false;
              },
              isDisabled:
                step() === 0
                  ? !existing && !place()
                  : !group.controls.title.value.trim() && step() > 1,
            }
          : {
              text: (
                <span data-testid="server-event-publish">
                  {existing ? <Trans>Save</Trans> : <Trans>Create event</Trans>}
                </span>
              ),
              onClick: (): false => {
                void onSubmit();
                return false;
              },
              isDisabled: saving(),
              isLoading: saving(),
            },
      ]}
      isDisabled={group.isPending || saving()}
    >
      <form ref={form} onSubmit={submit} data-testid="server-event-form">
        <Fields>
          <Part hidden={step() !== 0}>
            <StepChoices<PlaceKind>
              aria-label={t`Location`}
              value={placed() ? kind() : undefined}
              onChange={changeKind}
              options={[
                {
                  value: "Voice",
                  label: t`Voice channel`,
                  detail: t`Talk together with voice, video and screen sharing.`,
                  icon: <Icon name="speaker-high" size={24} />,
                  get below() {
                    return placeNeeds();
                  },
                },
                {
                  value: "Text",
                  label: t`Text channel`,
                  detail: t`Meet in the chat, for questions and announcements.`,
                  icon: <Icon name="hash" size={24} />,
                  get below() {
                    return placeNeeds();
                  },
                },
                {
                  value: "External",
                  label: t`Somewhere else`,
                  detail: t`A link, another app or a place in person.`,
                  icon: <Icon name="globe" size={24} />,
                  get below() {
                    return placeNeeds();
                  },
                },
              ]}
            />
            <Show when={!existing}>
              <FloatingSelect
                id="server-event-template"
                label={t`Start from`}
                value={template()}
                onChange={(event) => useTemplate(event.currentTarget.value)}
              >
                <MenuItem value="blank">{t`An empty event`}</MenuItem>
                <For each={EVENT_TEMPLATES}>
                  {(entry) => (
                    <MenuItem value={entry.id}>
                      {templateText(entry.id)[0]}
                    </MenuItem>
                  )}
                </For>
              </FloatingSelect>
            </Show>
          </Part>
          <Part plain hidden={step() !== 1}>
            <SettingsSection>
              <SettingsFormPanel>
                <Form2.TextField
                  minlength={1}
                  maxlength={100}
                  counter
                  name="title"
                  control={group.controls.title}
                  label={t({ message: "Title", context: "scheduled events" })}
                  data-testid="server-event-title"
                />
                <Form2.TextField
                  maxlength={1000}
                  counter
                  rows={3}
                  name="description"
                  control={group.controls.description}
                  label={t`Description (optional)`}
                  helper={t`Markdown works here.`}
                />
              </SettingsFormPanel>
            </SettingsSection>
            <SettingsSection
              title={<Trans>Cover</Trans>}
              description={
                <Trans>
                  Upload a picture of your own; it is cropped to 16:9. The ready
                  covers are there if you have none.
                </Trans>
              }
            >
              <SettingsFormPanel>
                <input
                  ref={coverInput}
                  type="file"
                  hidden
                  accept={ALLOWED_IMAGE_TYPES.join(",")}
                  onChange={onCoverPicked}
                  data-testid="server-event-cover-file"
                />
                <CoverPreview
                  type="button"
                  onClick={pickCover}
                  data-empty={!hasCover() || undefined}
                  aria-label={
                    hasCover() ? t`Change the cover` : t`Upload a cover picture`
                  }
                  data-testid="server-event-cover-preview"
                >
                  <Switch
                    fallback={
                      <CoverEmpty>
                        <Icon name="image" size={28} />
                        <span>
                          <Trans>No cover yet</Trans>
                        </span>
                      </CoverEmpty>
                    }
                  >
                    <Match when={readyCover()}>
                      {(chosen) => <DrawnCover kind={chosen()} />}
                    </Match>
                    <Match when={ownCoverUrl()}>
                      {(url) => (
                        <img
                          src={url()}
                          alt=""
                          data-testid="server-event-cover-own"
                        />
                      )}
                    </Match>
                  </Switch>
                </CoverPreview>
                <CoverActions>
                  <Button
                    size="sm"
                    variant="tonal"
                    onPress={pickCover}
                    data-testid="server-event-cover-upload"
                  >
                    <Icon name="upload-simple" size={16} />
                    {ownCoverUrl() && !readyCover() ? (
                      <Trans>Change picture</Trans>
                    ) : (
                      <Trans>Upload a picture</Trans>
                    )}
                  </Button>
                  <Show when={hasCover()}>
                    <Button
                      size="sm"
                      variant="text"
                      onPress={removeCover}
                      data-testid="server-event-cover-remove"
                    >
                      <Trans>Remove</Trans>
                    </Button>
                  </Show>
                </CoverActions>
                <Show when={coverWrongType()}>
                  <Hint role="alert">
                    <Trans>
                      This file is not a picture. Choose a PNG, JPEG, GIF or
                      WebP file.
                    </Trans>
                  </Hint>
                </Show>
                <Show when={coverTooBig()}>
                  <Hint role="alert">
                    <Trans>
                      This picture is too large. Choose a smaller one.
                    </Trans>
                  </Hint>
                </Show>
                <ReadyLabel id="server-event-ready-covers">
                  <Trans>Or a ready cover</Trans>
                </ReadyLabel>
                <Covers
                  role="radiogroup"
                  aria-labelledby="server-event-ready-covers"
                >
                  <For each={COVER_KINDS}>
                    {(coverKind, index) => (
                      <CoverChoice
                        type="button"
                        role="radio"
                        aria-checked={readyCover() === coverKind}
                        aria-label={t`Ready cover ${index() + 1}`}
                        onClick={() => {
                          if (readyCover() === coverKind)
                            return setReadyCover(undefined);
                          setReadyCover(coverKind);
                          group.controls.cover.setValue(null);
                        }}
                        data-testid={`server-event-cover-${coverKind}`}
                      >
                        <DrawnCover kind={coverKind} />
                      </CoverChoice>
                    )}
                  </For>
                </Covers>
              </SettingsFormPanel>
            </SettingsSection>
          </Part>
          <Part hidden={step() !== 2}>
            <SettingsSection>
              <SettingsFormPanel>
                <DateTimeField
                  label={t`Starts`}
                  value={start()}
                  min={existing?.status === "Active" ? undefined : new Date()}
                  hour12={hour12()}
                  testId="server-event-start"
                  // a running event keeps its start (the server refuses it)
                  disabled={existing?.status === "Active"}
                  helper={
                    existing?.status === "Active"
                      ? t`It has started, so the start stays as it is.`
                      : undefined
                  }
                  onChange={(value) => {
                    // keep the length when the start moves
                    const length =
                      start() && end()
                        ? end()!.getTime() - start()!.getTime()
                        : 0;
                    setStart(value);
                    if (length > 0) setEnd(new Date(value.getTime() + length));
                  }}
                />
                <Show when={hasEnd()}>
                  <DateTimeField
                    label={t({ message: "Ends", context: "scheduled events" })}
                    value={end()}
                    min={start()}
                    hour12={hour12()}
                    testId="server-event-end"
                    onChange={setEnd}
                  />
                </Show>
                <FloatingSelect
                  id="server-event-repeat"
                  label={t({ message: "Repeat", context: "scheduled events" })}
                  value={repeat()}
                  onChange={(event) =>
                    setRepeat(event.currentTarget.value as Repeat)
                  }
                >
                  <MenuItem value="None">{t`Does not repeat`}</MenuItem>
                  <MenuItem value="Daily">{t`Every day`}</MenuItem>
                  <MenuItem value="Weekly">{t`Every week`}</MenuItem>
                  <MenuItem value="EveryTwoWeeks">{t`Every 2 weeks`}</MenuItem>
                  <MenuItem value="Monthly">{t`Every month`}</MenuItem>
                </FloatingSelect>
              </SettingsFormPanel>
              <SettingsRow
                title={<Trans>Set an end time</Trans>}
                description={
                  hasEnd() ? undefined : (
                    <Trans>
                      Without an end time it ends 12 hours after it starts, or
                      when a manager ends it.
                    </Trans>
                  )
                }
                onClick={() => setHasEnd(!hasEnd())}
                control={(ids) => (
                  <Toggle
                    id="server-event-has-end"
                    aria-labelledby={ids.labelId}
                    checked={hasEnd()}
                    onChange={setHasEnd}
                  />
                )}
              />
            </SettingsSection>
            <Show when={settled(clashes)?.length}>
              <Warning role="status" data-testid="server-event-clash">
                <Icon name="warning" size={16} />
                <span>
                  <Trans>
                    At this time there is another event: {clashNames()}.
                  </Trans>
                </span>
              </Warning>
            </Show>
          </Part>
          <Part hidden={step() !== 3}>
            {/* the choices carry the title "Who sees it" themselves */}
            <SettingsSection>
              <SettingsFormPanel>
                <Show
                  when={!invitedOnly}
                  fallback={
                    <Hint>
                      <Trans>Only the invited people see this event.</Trans>
                    </Hint>
                  }
                >
                  <SettingsChoices<Visibility>
                    label={<Trans>Who sees it</Trans>}
                    value={visibility()}
                    onChange={setVisibility}
                    options={[
                      {
                        value: "Place",
                        title: <Trans>Everyone who sees its place</Trans>,
                        description: (
                          <Trans>Members who can open the channel.</Trans>
                        ),
                      },
                      {
                        value: "Roles",
                        title: <Trans>Some roles</Trans>,
                        description: (
                          <Trans>
                            The roles you choose, and the organisers.
                          </Trans>
                        ),
                      },
                      {
                        value: "Invited",
                        title: <Trans>Invited only</Trans>,
                        description: (
                          <Trans>
                            Only they and the organisers see this event. Nobody
                            else learns that it exists.
                          </Trans>
                        ),
                      },
                    ]}
                  />
                  <Show when={visibility() === "Invited"}>
                    <MemberPicker
                      server={props.server}
                      label={t`Invite people`}
                      value={invited()}
                      onChange={setInvited}
                      max={MAX_INVITED}
                      testId="server-event-invited"
                    />
                  </Show>
                  <Show when={visibility() === "Roles"}>
                    <RoleList data-testid="server-event-roles">
                      <For each={props.server.orderedRoles}>
                        {(role) => (
                          <Checkbox
                            checked={roles().includes(role.id)}
                            onChange={(event) =>
                              setRoles(
                                event.currentTarget.checked
                                  ? [...roles(), role.id]
                                  : roles().filter((id) => id !== role.id),
                              )
                            }
                          >
                            {role.name}
                          </Checkbox>
                        )}
                      </For>
                    </RoleList>
                  </Show>
                </Show>
                <FloatingSelect
                  id="server-event-attendee-list"
                  label={t`Who sees the names of the people coming`}
                  value={attendeeList()}
                  onChange={(event) =>
                    setAttendeeList(event.currentTarget.value as AttendeeList)
                  }
                >
                  <MenuItem value="Organisers">{t`Organisers only`}</MenuItem>
                  <MenuItem value="Participants">{t`People taking part`}</MenuItem>
                  <MenuItem value="Everyone">
                    {t`Everyone who sees the event`}
                  </MenuItem>
                </FloatingSelect>
              </SettingsFormPanel>
            </SettingsSection>
            <Show when={canManage()}>
              <SettingsSection
                title={<Trans>Helpers</Trans>}
                description={
                  <Trans>
                    Helpers can change this event and manage who comes, without
                    managing the server's other events.
                  </Trans>
                }
              >
                <SettingsFormPanel>
                  <MemberPicker
                    server={props.server}
                    label={t`Add a helper`}
                    value={helpers()}
                    onChange={setHelpers}
                    max={MAX_HELPERS}
                    exclude={[existing?.creator ?? client().user?.id ?? ""]}
                    testId="server-event-helpers"
                  />
                </SettingsFormPanel>
              </SettingsSection>
            </Show>
          </Part>
          <Part hidden={step() !== 4}>
            <SettingsSection title={<Trans>Seats</Trans>}>
              <SettingsRow
                title={<Trans>Seat limit</Trans>}
                description={
                  <Trans>After it, people join a waiting list in order.</Trans>
                }
                onClick={() => setLimited(!limited())}
                control={(ids) => (
                  <Toggle
                    id="server-event-limited"
                    aria-labelledby={ids.labelId}
                    checked={limited()}
                    onChange={setLimited}
                  />
                )}
              />
              <Show when={limited()}>
                <SettingsFormPanel>
                  <TextField
                    variant="outlined"
                    type="number"
                    min={1}
                    max={MAX_SEATS}
                    label={t`Seats`}
                    value={seats()}
                    onChange={(event) => setSeats(event.currentTarget.value)}
                    data-testid="server-event-seats"
                  />
                </SettingsFormPanel>
                <SettingsRow
                  title={<Trans>Waiting list</Trans>}
                  onClick={() => setWaitlist(!waitlist())}
                  control={(ids) => (
                    <Toggle
                      id="server-event-waitlist"
                      aria-labelledby={ids.labelId}
                      checked={waitlist()}
                      onChange={setWaitlist}
                    />
                  )}
                />
              </Show>
            </SettingsSection>
            <SettingsSection
              title={<Trans>Remind the people who are coming</Trans>}
              description={
                <Trans>
                  Up to 3. Each person can switch reminders off for themselves.
                </Trans>
              }
            >
              {/* one Settings row each: the words at the start, the switch at
                the end, as the seat limit above (owner, 2026-11-20) */}
              <For each={REMINDER_CHOICES}>
                {(minutes) => {
                  const on = () => reminders().includes(minutes);
                  const full = () =>
                    !on() && reminders().length >= MAX_REMINDERS;
                  const set = (value: boolean) =>
                    setReminders(
                      value
                        ? [
                            ...reminders().filter((other) => other !== minutes),
                            minutes,
                          ]
                        : reminders().filter((other) => other !== minutes),
                    );
                  return (
                    <SettingsRow
                      data-testid={`server-event-reminder-${minutes}`}
                      title={
                        <Trans>
                          {reminderSpan(minutes, i18n().locale ?? "en")} before
                        </Trans>
                      }
                      disabled={full()}
                      onClick={() => !full() && set(!on())}
                      control={(ids) => (
                        <Toggle
                          aria-labelledby={ids.labelId}
                          checked={on()}
                          disabled={full()}
                          onChange={set}
                        />
                      )}
                    />
                  );
                }}
              </For>
            </SettingsSection>
          </Part>
          <Part hidden={step() !== LAST_STEP}>
            {/* how it shows in the list, as it is typed */}
            <SettingsSection>
              <div aria-hidden="true" data-testid="server-event-preview">
                <SettingsRow
                  icon={
                    <DateMark>
                      <b>{previewDay().day}</b>
                      <small>{previewDay().month}</small>
                    </DateMark>
                  }
                  title={
                    <PreviewTitle dir="auto">
                      {group.controls.title.value.trim() ||
                        t({ message: "Title", context: "scheduled events" })}
                    </PreviewTitle>
                  }
                  description={
                    <PreviewMeta>
                      <span>{previewWhen()}</span>
                      <span aria-hidden="true">·</span>
                      <bdi>{previewPlace()}</bdi>
                    </PreviewMeta>
                  }
                />
              </div>
            </SettingsSection>
          </Part>

          <Show when={problem()}>
            <Failure role="alert" data-testid="server-event-problem">
              <Icon name="warning-circle" size={18} />
              <span>{problemText(problem())}</span>
            </Failure>
          </Show>
          <Show when={error()}>
            <Failure role="alert" data-testid="server-event-error">
              <Icon name="warning-circle" size={18} />
              <span>
                <TranslatedError error={error()} />
              </span>
            </Failure>
          </Show>
        </Fields>
      </form>
    </Dialog>
  );
}

/** One step: all of them stay in place, so nothing typed is lost */
const Part = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    "&[hidden]": { display: "none" },
  },
  variants: {
    // fields alone need no box of their own inside the card
    plain: {
      true: {
        "& [data-settings-card]": {
          border: "none",
          background: "none",
          boxShadow: "none",
          overflow: "visible",
        },
        "& [data-settings-card] > *": { padding: 0 },
      },
    },
  },
});

const Fields = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    // every label, helper and counter starts on the reading side
    textAlign: "start",
  },
});

const PreviewTitle = styled("span", {
  base: {
    display: "block",
    fontWeight: 600,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const PreviewMeta = styled("span", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0 8px",
    "& > span[aria-hidden]": { color: "var(--z-fg-muted)" },
  },
});

const Warning = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-status-warning)",
  },
});

/** The chosen cover, as wide as the form, 16:9 */
const CoverPreview = styled("button", {
  base: {
    all: "unset",
    boxSizing: "border-box",
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: "100%",
    aspectRatio: "16 / 9",
    maxHeight: "220px",
    borderRadius: "var(--z-radius, 10px)",
    overflow: "hidden",
    cursor: "pointer",
    background: "var(--z-bg-input)",
    "& > img, & > div": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
    },
    "&[data-empty]": {
      border:
        "1px dashed color-mix(in srgb, var(--z-fg-primary) 22%, transparent)",
    },
    "&:hover[data-empty]": {
      borderColor: "color-mix(in srgb, var(--z-fg-primary) 40%, transparent)",
    },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const CoverEmpty = styled("span", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "currentColor",
  },
});

const CoverActions = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
  },
});

const ReadyLabel = styled("div", {
  base: {
    marginBlockStart: "4px",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
  },
});

const Covers = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
    gap: "8px",
    marginBlockStart: "-8px",
  },
});

const CoverChoice = styled("button", {
  base: {
    aspectRatio: "16 / 9",
    // the phones' 44 px minimum made each 16:9 picture 78 px wide, and five
    // of them ran out of the box; the unseen tap area keeps the 44 px
    minWidth: "0 !important",
    minHeight: "0 !important",
    padding: 0,
    border: "none",
    borderRadius: "var(--z-radius-sm, 6px)",
    overflow: "hidden",
    cursor: "pointer",
    background: "var(--z-bg-input)",
    "&[aria-checked=true]": {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "2px",
    },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const RoleList = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    maxHeight: "168px",
    overflowY: "auto",
  },
});

const Hint = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-muted)",
  },
});

const Failure = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    padding: "12px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
    lineHeight: "18px",
    border: "var(--z-box-border)",
    "--z-icon-color": "var(--z-danger)",
  },
});
