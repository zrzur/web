import {
  type JSX,
  For,
  Show,
  createEffect,
  createResource,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { regionChoices } from "@revolt/client/regions";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import { cropProcess } from "@revolt/modal/modals/CropProcess";
import { useNavigate } from "@revolt/routing";
import {
  Button,
  DateTimeField,
  Header,
  MenuItem,
  NumberStepper,
  TextField,
  Toggle,
} from "@revolt/ui";
import { FileInput } from "@revolt/ui/components/utils/files";
import { Icon } from "@revolt/ui/icons/Icon";

import { FormatGlyph } from "./FormatGlyph";

import { MemberPicker } from "../events/MemberPicker";

import { GamePicker } from "./GamePicker";
import { useTournamentLabels } from "./labels";
import {
  BackLink,
  Body,
  Box,
  ControlRow,
  Field,
  FormGrid,
  LevelLock,
  LimitHint,
  Note,
  Page,
  Problem,
  Select,
  Title,
  TournamentError,
  moveWithArrows,
} from "./parts";
import {
  TOP_LEVEL,
  limitOf,
  serverPerks,
  serverTournaments,
} from "./serverSettings";
import {
  type BestOf,
  type RemovableField,
  type TournamentBody,
  type TournamentFormat,
  BEST_OF,
  FORMATS,
  canManageTournaments,
  fileUrl,
  tournamentApi,
} from "./tournamentApi";
import {
  type TournamentDraft,
  LIMITS,
  bodyOf,
  defaultDraft,
  draftFrom,
  draftProblems,
  hasFinal,
  mapsOf,
  newQuestionId,
  roundsScheduled,
} from "./tournamentRules";

/** What only changes before a tournament runs (the API refuses it after) */
const STRUCTURAL = [
  "format",
  "team_size",
  "max_participants",
  "registration_opens_at",
  "registration_closes_at",
  "starts_at",
  "checkin_minutes",
  "best_of",
  "groups",
  "questions",
  "veto",
  "round_days",
] as const;

/** Days a league round can last */
const ROUND_DAY_CHOICES = [1, 2, 3, 4, 5, 7, 10, 14];
/** Bans the veto can have, both sides together */
const VETO_BAN_CHOICES = [0, 1, 2, 3, 4, 5, 6];

/** Check-in lengths offered (0 = no check-in) */
const CHECKIN_CHOICES = [0, 5, 10, 15, 30, 45, 60, 90, 120, 180];
/** No-show waits offered */
const NO_SHOW_CHOICES = [5, 10, 15, 20, 30, 45, 60];

/**
 * Create or edit a tournament: every field of the contract, with the
 * server's defaults (Server settings → Tournaments) and the limits of the
 * server's level (proposal 0007). Problems show under their field once the
 * form was sent, or as soon as a field was left.
 */
export function TournamentForm(props: { server: Server; editing?: string }) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const { openModal } = useModals();
  const navigate = useNavigate();
  const labels = useTournamentLabels();
  const api = () => tournamentApi(client());

  const settings = () => serverTournaments(client(), props.server.id);
  const perks = () => serverPerks(client(), props.server.id);

  const [existing] = createResource(
    () => props.editing,
    (id) => api().get(props.server.id, id),
  );
  const [draft, setDraft] = createSignal<TournamentDraft>(
    defaultDraft(new Date(), settings()),
  );
  // an edit starts from the tournament as it is
  createEffect(
    on(
      () => existing()?.tournament,
      (value) => {
        if (!value) return;
        setDraft(draftFrom(value));
        setMapsText((value.veto?.maps ?? []).join("\n"));
      },
    ),
  );
  const original = () => existing()?.tournament;
  /** Times, size and format only change before the tournament runs */
  const locked = () =>
    !!original() &&
    !["Draft", "Registration", "CheckIn"].includes(original()!.status);

  const [tried, setTried] = createSignal(false);
  const [left, setLeft] = createSignal<Set<string>>(new Set());
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [uploading, setUploading] = createSignal(false);
  const [iconPreview, setIconPreview] = createSignal<string>();
  onCleanup(() => {
    const preview = iconPreview();
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
  });
  /** The veto's maps as typed (one per line) */
  const [mapsText, setMapsText] = createSignal("");

  const set = <K extends keyof TournamentDraft>(
    key: K,
    value: TournamentDraft[K],
  ) => setDraft({ ...draft(), [key]: value });
  const touch = (key: string) => setLeft(new Set([...left(), key]));

  // a new tournament follows the server's "public by default" even when
  // its settings arrive after the form opened, until the field is changed
  let publicChosen = false;
  createEffect(
    on(
      () => settings()?.public_by_default,
      (byDefault) => {
        if (props.editing || publicChosen || byDefault === undefined) return;
        if (draft().public !== (byDefault === true))
          set("public", byDefault === true);
      },
    ),
  );

  // the limits of the server's level, on top of the contract's
  const places = () => limitOf(perks(), "tournament_participants");
  const teamSize = () => limitOf(perks(), "tournament_team_size");
  const formatAllowed = (format: TournamentFormat) => {
    const allowed = perks().tournament_formats;
    // an edit keeps the format it has
    return (
      !allowed || allowed.includes(format) || original()?.format === format
    );
  };
  const belowTop = () => (perks().level ?? TOP_LEVEL) < TOP_LEVEL;
  const commentators = () => limitOf(perks(), "tournament_commentators");
  const listeners = () => limitOf(perks(), "tournament_listeners");
  /** Weekly editions need level 3; one already on stays editable */
  const repeatLocked = () =>
    perks().tournament_repeat === false && !original()?.repeat_weekly;

  const setQuestion = (
    index: number,
    change: Partial<TournamentDraft["questions"][number]>,
  ) =>
    set(
      "questions",
      draft().questions.map((q, i) => (i === index ? { ...q, ...change } : q)),
    );

  const problems = () => {
    const out: Partial<Record<keyof TournamentDraft, string>> = {};
    for (const [key, problem] of Object.entries(draftProblems(draft())))
      out[key as keyof TournamentDraft] = labels.problem(problem!);
    const maxPlaces = places().max;
    if (
      !out.maxParticipants &&
      maxPlaces &&
      draft().maxParticipants > maxPlaces
    )
      out.maxParticipants = t`This server's level allows up to ${plural(maxPlaces, { one: "# place", other: "# places" })}.`;
    const maxTeam = teamSize().max;
    if (!out.teamSize && maxTeam && draft().teamSize > maxTeam)
      out.teamSize = t`This server's level allows teams of up to ${maxTeam}.`;
    const maxVoices = commentators().max;
    if (
      !out.commentators &&
      draft().commentary &&
      maxVoices !== undefined &&
      draft().commentators.length > maxVoices
    )
      out.commentators = t`Commentators at this server's level: up to ${maxVoices}.`;
    if (!formatAllowed(draft().format))
      out.format = t`This format needs a server at level 3.`;
    return out;
  };
  const shownProblem = (key: keyof TournamentDraft) =>
    tried() || left().has(key) ? problems()[key] : undefined;
  const valid = () => Object.keys(problems()).length === 0;

  /** The game picture shown in the picker: the new one, or the saved one */
  const gamePicture = () =>
    iconPreview() ??
    (draft().gameIcon
      ? fileUrl(
          instance.mediaUrl,
          original()?.game.icon ?? draft().gameIcon,
          "icons",
        )
      : null) ??
    null;

  /**
   * The picker clears before it hands over a new file, in the same turn:
   * only a clear that no file follows removes the picture
   */
  let picks = 0;
  function pickGamePicture(files: File[] | null) {
    const file = files?.[0];
    if (file) {
      picks++;
      void uploadIcon(file);
      return;
    }
    const at = picks;
    queueMicrotask(() => {
      if (picks !== at) return;
      set("gameIcon", undefined);
      const before = iconPreview();
      if (before?.startsWith("blob:")) URL.revokeObjectURL(before);
      setIconPreview(undefined);
    });
  }

  async function uploadIcon(file?: File) {
    if (!file) return;
    setUploading(true);
    setError(undefined);
    try {
      const id = await client().uploadFile("icons", file, instance.mediaUrl);
      set("gameIcon", id);
      const before = iconPreview();
      if (before?.startsWith("blob:")) URL.revokeObjectURL(before);
      setIconPreview(URL.createObjectURL(file));
    } catch (err) {
      setError(err);
    } finally {
      setUploading(false);
    }
  }

  async function submit(event?: Event) {
    event?.preventDefault();
    setTried(true);
    if (!valid() || pending()) return;
    setPending(true);
    setError(undefined);
    try {
      const body = bodyOf(draft());
      let saved: string;
      if (original()) {
        const remove: RemovableField[] = [];
        const before = original()!;
        if (before.prize && !body.prize) remove.push("Prize");
        if (before.game.icon && !body.game_icon) remove.push("GameIcon");
        if (before.game_ref && !body.game_ref) remove.push("GameRef");
        if (before.announce_channel && !body.announce_channel)
          remove.push("AnnounceChannel");
        if (before.participant_role && !body.participant_role)
          remove.push("ParticipantRole");
        if (before.champion_role && !body.champion_role)
          remove.push("ChampionRole");
        if (before.commentary?.enabled && !body.commentary)
          remove.push("Commentary");
        const sent: Partial<TournamentBody> = { ...body };
        if (locked()) {
          // under way: the structure stays, and the server refuses any of it
          for (const key of STRUCTURAL) delete sent[key];
        } else {
          if (before.groups && !body.groups) remove.push("Groups");
          if (before.veto && !body.veto) remove.push("Veto");
          if (before.round_days && !body.round_days) remove.push("RoundDays");
        }
        // an icon already there is sent back as it is
        if (
          sent.game_icon &&
          sent.game_icon ===
            (typeof before.game.icon === "string"
              ? before.game.icon
              : before.game.icon?._id)
        )
          delete sent.game_icon;
        // the same catalogue game is not looked up again
        if (sent.game_ref && sent.game_ref.id === before.game_ref?.id)
          delete sent.game_ref;
        await api().edit(props.server.id, before._id, {
          ...sent,
          ...(remove.length ? { remove } : {}),
        });
        saved = before._id;
      } else {
        const created = await api().create(props.server.id, body);
        saved = created._id;
        // the server's default referees, when it has any
        const referees = settings()?.referees ?? [];
        if (saved && referees.length)
          await api()
            .referees(props.server.id, saved, referees)
            .catch(() => undefined);
      }
      // never `/tournaments/undefined`: without an id the list opens
      navigate(
        saved
          ? `/server/${props.server.id}/tournaments/${saved}`
          : `/server/${props.server.id}/tournaments`,
      );
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const back = () =>
    props.editing
      ? `/server/${props.server.id}/tournaments/${props.editing}`
      : `/server/${props.server.id}/tournaments`;

  const textChannels = () =>
    props.server.channels.filter(
      (channel) => channel.type === "TextChannel" && !channel.voice,
    );
  const roles = () => props.server.orderedRoles.filter((role) => !role.owner);

  const problemLine = (key: keyof TournamentDraft) => (
    <Show when={shownProblem(key)}>
      <span data-problem role="alert" data-testid={`problem-${key}`}>
        {shownProblem(key)}
      </span>
    </Show>
  );

  const row = (
    title: JSX.Element,
    description: JSX.Element,
    checked: () => boolean,
    change: (value: boolean) => void,
    testId: string,
  ) => (
    <SwitchRow>
      <div>
        <strong>{title}</strong>
        <Note>{description}</Note>
      </div>
      <Toggle
        checked={checked()}
        onChange={change}
        aria-label={typeof title === "string" ? title : undefined}
        id={testId}
      />
    </SwitchRow>
  );

  return (
    <Page data-testid="tournament-form">
      <Header placement="primary">
        <Title>
          <BackLink
            href={back()}
            onClick={(event) => {
              event.preventDefault();
              navigate(back());
            }}
          >
            <span>{t`Tournaments`}</span>
            <Icon name="caret-right" size={16} />
          </BackLink>
          <h1>{props.editing ? t`Edit tournament` : t`New tournament`}</h1>
        </Title>
      </Header>
      <Body>
        <Show
          when={canManageTournaments(props.server)}
          fallback={
            <Problem role="alert">
              <Trans>
                You need the Manage tournaments permission to create or edit
                tournaments.
              </Trans>
            </Problem>
          }
        >
          <Show when={!props.editing || existing()} fallback={<Note>…</Note>}>
            <form onSubmit={submit} novalidate>
              <Stack>
                {/* what and which game */}
                <Box>
                  <h2>
                    <Icon name="trophy" size={18} />
                    <Trans>The tournament</Trans>
                  </h2>
                  <FormGrid>
                    <div data-span>
                      <TextField
                        label={t`Name`}
                        value={draft().name}
                        maxlength={LIMITS.name}
                        counter
                        required
                        error={shownProblem("name")}
                        onInput={(event) =>
                          set("name", event.currentTarget.value)
                        }
                        onBlur={() => touch("name")}
                        data-testid="field-name"
                      />
                    </div>
                    {/* the game and its picture: one row, the tile at the
                        field's height (layout spec §1) */}
                    <GameRow data-span>
                      <GamePicker
                        name={draft().game}
                        picked={draft().gameRef}
                        maxlength={LIMITS.game}
                        error={shownProblem("game")}
                        onName={(name) => set("game", name)}
                        onPick={(game) => set("gameRef", game)}
                        onBlur={() => touch("game")}
                        search={(query) => api().searchGames(query)}
                      />
                      <Field data-testid="field-game-picture">
                        <span>
                          <Trans>Picture</Trans>
                        </span>
                        <IconRow>
                          <FileInput
                            accept="image/*"
                            file={gamePicture()}
                            onFiles={pickGamePicture}
                            label={t`Choose a game picture`}
                            removeCorner
                            imageJustify={false}
                            imageRounded={false}
                            imageHeight={44}
                            maxSize={
                              instance.limits?.()?.file_upload_size_limits
                                ?.icons
                            }
                            process={cropProcess({
                              ratio: 1,
                              ratioLabel: t`Square`,
                              openModal,
                              allowModeToggle: false,
                            })}
                            required={false}
                            disabled={uploading()}
                          />
                        </IconRow>
                      </Field>
                    </GameRow>
                  </FormGrid>
                </Box>

                {/* how it is played */}
                <Box>
                  <h2>
                    <Icon name="bracket" size={18} />
                    <Trans>Format</Trans>
                  </h2>
                  <Formats
                    role="radiogroup"
                    aria-label={t`Format`}
                    onKeyDown={moveWithArrows}
                  >
                    <For each={FORMATS}>
                      {(format) => (
                        <FormatCard
                          type="button"
                          role="radio"
                          aria-checked={draft().format === format}
                          tabIndex={draft().format === format ? 0 : -1}
                          aria-disabled={!formatAllowed(format) || locked()}
                          data-testid={`format-${format}`}
                          onClick={() => {
                            if (!formatAllowed(format) || locked()) return;
                            set("format", format);
                          }}
                        >
                          <Glyph>
                            <FormatGlyph format={format} />
                          </Glyph>
                          <Mark aria-hidden="true">
                            <Icon name="check" size={12} />
                          </Mark>
                          <span>
                            <strong>{labels.format(format)}</strong>
                            <Show when={!formatAllowed(format)}>
                              <LevelLock server={props.server} />
                            </Show>
                          </span>
                          <small>
                            {
                              {
                                SingleElimination: t`Lose once and you are out. Top seeds meet late.`,
                                DoubleElimination: t`Two losses to go out: winners' and losers' brackets, then a grand final.`,
                                RoundRobin: t`Everyone plays everyone; the table decides.`,
                                GroupsKnockout: t`Groups play a league; the best of each go on to a knockout.`,
                              }[format]
                            }
                          </small>
                        </FormatCard>
                      )}
                    </For>
                  </Formats>
                  {problemLine("format")}
                  <FormGrid>
                    <Field>
                      <span>
                        <Trans>Players per entry</Trans>
                      </span>
                      <NumberStepper
                        aria-label={t`Players per entry`}
                        min={LIMITS.teamSize[0]}
                        max={teamSize().max ?? LIMITS.teamSize[1]}
                        value={draft().teamSize}
                        disabled={locked()}
                        aria-invalid={!!shownProblem("teamSize")}
                        data-testid="field-team-size"
                        onChange={(n) => set("teamSize", n ?? 0)}
                        onBlur={() => touch("teamSize")}
                      />
                      <small>
                        {draft().teamSize === 1
                          ? t`1 means solo: everyone plays for themselves.`
                          : t`Teams of ${draft().teamSize}: a captain registers and invites the others.`}
                      </small>
                      <LimitHint {...teamSize()} server={props.server} />
                      {problemLine("teamSize")}
                    </Field>
                    <Field>
                      <span>
                        <Trans>Places</Trans>
                      </span>
                      <NumberStepper
                        aria-label={t`Places`}
                        min={LIMITS.maxParticipants[0]}
                        max={places().max ?? LIMITS.maxParticipants[1]}
                        value={draft().maxParticipants}
                        disabled={locked()}
                        aria-invalid={!!shownProblem("maxParticipants")}
                        data-testid="field-max"
                        onChange={(n) => set("maxParticipants", n ?? 0)}
                        onBlur={() => touch("maxParticipants")}
                      />
                      <small>
                        <Trans>
                          When it is full, new entries join the waitlist.
                        </Trans>
                      </small>
                      <LimitHint {...places()} server={props.server} />
                      {problemLine("maxParticipants")}
                    </Field>
                    <Show when={draft().format === "GroupsKnockout"}>
                      <Field>
                        <span>
                          <Trans>Groups</Trans>
                        </span>
                        <NumberStepper
                          aria-label={t`Groups`}
                          min={LIMITS.groups[0]}
                          max={LIMITS.groups[1]}
                          value={draft().groupCount}
                          disabled={locked()}
                          aria-invalid={!!shownProblem("groupCount")}
                          data-testid="field-groups"
                          onChange={(n) => set("groupCount", n ?? 0)}
                          onBlur={() => touch("groupCount")}
                        />
                        {problemLine("groupCount")}
                      </Field>
                      <Field>
                        <span>
                          <Trans>Go on from each group</Trans>
                        </span>
                        <NumberStepper
                          aria-label={t`Go on from each group`}
                          min={LIMITS.advance[0]}
                          max={LIMITS.advance[1]}
                          value={draft().groupAdvance}
                          disabled={locked()}
                          aria-invalid={!!shownProblem("groupAdvance")}
                          data-testid="field-advance"
                          onChange={(n) => set("groupAdvance", n ?? 0)}
                          onBlur={() => touch("groupAdvance")}
                        />
                        {problemLine("groupAdvance")}
                      </Field>
                    </Show>
                    <Field>
                      <span>
                        <Trans>Matches</Trans>
                      </span>
                      <Select
                        value={draft().bestOf}
                        data-testid="field-best-of"
                        onChange={(event) =>
                          set(
                            "bestOf",
                            Number(event.currentTarget.value) as BestOf,
                          )
                        }
                      >
                        <For each={BEST_OF}>
                          {(n) => (
                            <MenuItem
                              value={String(n)}
                            >{t`Best of ${n}`}</MenuItem>
                          )}
                        </For>
                      </Select>
                    </Field>
                    <Show when={hasFinal(draft().format)}>
                      <Field>
                        <span>
                          <Trans>The final</Trans>
                        </span>
                        <Select
                          value={draft().finalBestOf ?? 0}
                          data-testid="field-final-best-of"
                          onChange={(event) => {
                            const value = Number(event.currentTarget.value);
                            set(
                              "finalBestOf",
                              value ? (value as BestOf) : undefined,
                            );
                          }}
                        >
                          <MenuItem value="0">{t`Like the other matches`}</MenuItem>
                          <For each={BEST_OF}>
                            {(n) => (
                              <MenuItem
                                value={String(n)}
                              >{t`Best of ${n}`}</MenuItem>
                            )}
                          </For>
                        </Select>
                      </Field>
                    </Show>
                  </FormGrid>
                </Box>

                {/* when */}
                <Box>
                  <h2>
                    <Icon name="calendar" size={18} />
                    <Trans>Dates</Trans>
                  </h2>
                  <Show when={locked()}>
                    <Note>
                      <Trans>
                        The tournament is under way: its dates, size and format
                        stay as they are.
                      </Trans>
                    </Note>
                  </Show>
                  <FormGrid>
                    <DateTimeField
                      label={t`Registration opens`}
                      value={draft().opensAt}
                      disabled={locked()}
                      testId="field-opens"
                      onChange={(value) => set("opensAt", value)}
                    />
                    <DateTimeField
                      label={t`Registration closes`}
                      value={draft().closesAt}
                      disabled={locked()}
                      error={shownProblem("closesAt") ?? false}
                      testId="field-closes"
                      onChange={(value) => set("closesAt", value)}
                    />
                    <DateTimeField
                      label={t`Play starts`}
                      value={draft().startsAt}
                      disabled={locked()}
                      error={shownProblem("startsAt") ?? false}
                      testId="field-starts"
                      onChange={(value) => set("startsAt", value)}
                    />
                    <Field>
                      <span>
                        <Trans>Check-in</Trans>
                      </span>
                      <Select
                        value={draft().checkinMinutes}
                        disabled={locked()}
                        data-testid="field-checkin"
                        onChange={(event) =>
                          set(
                            "checkinMinutes",
                            Number(event.currentTarget.value),
                          )
                        }
                      >
                        <For each={CHECKIN_CHOICES}>
                          {(n) => (
                            <MenuItem value={String(n)}>
                              {n === 0
                                ? t`No check-in`
                                : t`Opens ${plural(n, { one: "# minute before the start", other: "# minutes before the start" })}`}
                            </MenuItem>
                          )}
                        </For>
                      </Select>
                      <small>
                        <Trans>
                          Who hasn't checked in when play starts loses their
                          place to the waitlist.
                        </Trans>
                      </small>
                      {problemLine("checkinMinutes")}
                    </Field>
                    <Field>
                      <span>
                        <Trans>No-show after</Trans>
                      </span>
                      <Select
                        value={draft().noShowMinutes}
                        data-testid="field-no-show"
                        onChange={(event) =>
                          set(
                            "noShowMinutes",
                            Number(event.currentTarget.value),
                          )
                        }
                      >
                        <For each={NO_SHOW_CHOICES}>
                          {(n) => (
                            <MenuItem
                              value={String(n)}
                            >{t`${plural(n, { one: "# minute", other: "# minutes" })}`}</MenuItem>
                          )}
                        </For>
                      </Select>
                      <small>
                        <Trans>
                          A side not ready this long after its match is ready
                          loses the match.
                        </Trans>
                      </small>
                    </Field>
                    <Show when={roundsScheduled(draft().format)}>
                      <Field>
                        <span>
                          <Trans>Match times</Trans>
                        </span>
                        <Select
                          value={draft().roundDays}
                          disabled={locked()}
                          data-testid="field-round-days"
                          onChange={(event) =>
                            set("roundDays", Number(event.currentTarget.value))
                          }
                        >
                          <MenuItem value="0">
                            {t`All at the start, one round after another`}
                          </MenuItem>
                          <For each={ROUND_DAY_CHOICES}>
                            {(n) => (
                              <MenuItem value={String(n)}>
                                {t`${plural(n, { one: "Players pick a time, # day per round", other: "Players pick a time, # days per round" })}`}
                              </MenuItem>
                            )}
                          </For>
                        </Select>
                        <small>
                          <Trans>
                            Captains agree on a time for each match inside its
                            round; organisers and referees can set it.
                          </Trans>
                        </small>
                        {problemLine("roundDays")}
                      </Field>
                    </Show>
                  </FormGrid>
                  <LockedLine>
                    {row(
                      t`Run it every week`,
                      t`A week after the final, a new edition with the same settings opens by itself.`,
                      () => draft().repeatWeekly,
                      (value) => {
                        if (repeatLocked()) return;
                        set("repeatWeekly", value);
                      },
                      "field-repeat",
                    )}
                    <Show when={repeatLocked()}>
                      <LevelLock server={props.server} />
                    </Show>
                  </LockedLine>
                </Box>

                {/* who may take part */}
                <Box>
                  <h2>
                    <Icon name="users-three" size={18} />
                    <Trans>Who can take part</Trans>
                  </h2>
                  {row(
                    t`Members only`,
                    t`Only members of this server can register.`,
                    () => draft().membersOnly,
                    (value) => set("membersOnly", value),
                    "field-members-only",
                  )}
                  {row(
                    t`Approve each entry`,
                    t`Entries wait until an organiser approves them.`,
                    () => draft().approvalRequired,
                    (value) => set("approvalRequired", value),
                    "field-approval",
                  )}
                  <FormGrid>
                    <Field>
                      <span>
                        <Trans>Account at least this many days old</Trans>
                      </span>
                      <NumberStepper
                        aria-label={t`Account at least this many days old`}
                        min={0}
                        max={LIMITS.accountAge[1]}
                        value={draft().minAccountAgeDays}
                        aria-invalid={!!shownProblem("minAccountAgeDays")}
                        onChange={(n) => set("minAccountAgeDays", n ?? 0)}
                        onBlur={() => touch("minAccountAgeDays")}
                      />
                      <small>
                        <Trans>
                          0 lets every account in. Keeps out new throwaway
                          accounts.
                        </Trans>
                      </small>
                      {problemLine("minAccountAgeDays")}
                    </Field>
                    <Field>
                      <span>
                        <Trans>Region</Trans>
                      </span>
                      <Select
                        value={draft().region}
                        data-testid="field-region"
                        onChange={(event) =>
                          set(
                            "region",
                            event.currentTarget
                              .value as TournamentDraft["region"],
                          )
                        }
                      >
                        <For each={regionChoices(draft().region)}>
                          {(region) => (
                            <MenuItem value={String(region)}>
                              {labels.region(region)}
                            </MenuItem>
                          )}
                        </For>
                      </Select>
                      <small>
                        <Trans>
                          A label for Discover; nobody is kept out by it.
                        </Trans>
                      </small>
                    </Field>
                  </FormGrid>
                </Box>

                {/* rules and prize */}
                <Box>
                  <h2>
                    <Icon name="medal" size={18} />
                    <Trans>Rules and prize</Trans>
                  </h2>
                  <TextField
                    label={t`Rules`}
                    value={draft().rules}
                    autosize
                    min-rows={4}
                    max-rows={14}
                    maxlength={LIMITS.rules}
                    counter
                    error={shownProblem("rules")}
                    placeholder={t`Settings, maps, how to report a score, what counts as a no-show…`}
                    onInput={(event) => set("rules", event.currentTarget.value)}
                  />
                  <TextField
                    label={t`Prize (optional)`}
                    value={draft().prize}
                    maxlength={LIMITS.prize}
                    counter
                    error={shownProblem("prize")}
                    placeholder={t`e.g. a champion role and a shout-out`}
                    onInput={(event) => set("prize", event.currentTarget.value)}
                  />
                  <Note>
                    <Icon name="info" size={14} />{" "}
                    <Trans>
                      The prize is your server's own: players see what you write
                      here. Zrzur takes no part in it and handles no entry fees,
                      bets or payments.
                    </Trans>
                  </Note>
                </Box>

                {/* what registering asks */}
                <Box data-testid="form-registration">
                  <h2>
                    <Icon name="list-checks" size={18} />
                    <Trans>Registration</Trans>
                  </h2>
                  {row(
                    t`Players accept the rules`,
                    t`Registering needs a tick on "I have read the rules and accept them".`,
                    () => draft().rulesAcceptance,
                    (value) => set("rulesAcceptance", value),
                    "field-rules-acceptance",
                  )}
                  {problemLine("rulesAcceptance")}
                  <Note>
                    <Trans>
                      Questions players answer when they register, such as an
                      in-game name or a rank. Organisers and referees see the
                      answers.
                    </Trans>
                  </Note>
                  <For each={draft().questions}>
                    {(question, index) => (
                      <QuestionRow data-testid="question-row">
                        <TextField
                          label={t`Question ${index() + 1}`}
                          value={question.label}
                          maxlength={LIMITS.questionLabel}
                          disabled={locked()}
                          placeholder={t`e.g. Your in-game name`}
                          onInput={(event) =>
                            setQuestion(index(), {
                              label: event.currentTarget.value,
                            })
                          }
                          data-testid={`question-${index()}`}
                        />
                        <label>
                          <Toggle
                            checked={question.required}
                            disabled={locked()}
                            onChange={(value) =>
                              setQuestion(index(), { required: value })
                            }
                            aria-label={t`Required`}
                          />
                          <span>
                            <Trans>Required</Trans>
                          </span>
                        </label>
                        <Button
                          size="xl"
                          variant="text"
                          isDisabled={locked()}
                          aria-label={t`Remove question`}
                          onPress={() =>
                            set(
                              "questions",
                              draft().questions.filter((_, i) => i !== index()),
                            )
                          }
                        >
                          <Icon name="trash" size={16} />
                        </Button>
                      </QuestionRow>
                    )}
                  </For>
                  {problemLine("questions")}
                  <Show
                    when={
                      draft().questions.length < LIMITS.questions && !locked()
                    }
                  >
                    <div>
                      <Button
                        size="sm"
                        variant="tonal"
                        data-testid="question-add"
                        onPress={() =>
                          set("questions", [
                            ...draft().questions,
                            {
                              id: newQuestionId(draft().questions),
                              label: "",
                              required: true,
                            },
                          ])
                        }
                      >
                        <Icon name="plus" size={16} />
                        <Trans>Add a question</Trans>
                      </Button>
                    </div>
                  </Show>
                </Box>

                {/* the map veto before each match */}
                <Box data-testid="form-veto">
                  <h2>
                    <Icon name="prohibit" size={18} />
                    <Trans>Map veto</Trans>
                  </h2>
                  {row(
                    t`Veto before each match`,
                    t`The two captains ban maps in turn, then pick one for each game. The last map left decides.`,
                    () => draft().veto,
                    (value) => {
                      if (locked()) return;
                      set("veto", value);
                    },
                    "field-veto",
                  )}
                  <Show when={draft().veto}>
                    <FormGrid>
                      <TextField
                        label={t`Maps (one per line)`}
                        value={mapsText()}
                        autosize
                        // grows with the list: four lines at least, fifteen at most
                        rows={Math.min(
                          15,
                          Math.max(4, mapsText().split("\n").length),
                        )}
                        max-rows={15}
                        disabled={locked()}
                        placeholder={t`e.g. Ascent, Bind, Haven… or characters`}
                        onInput={(event) => {
                          setMapsText(event.currentTarget.value);
                          set("vetoMaps", mapsOf(event.currentTarget.value));
                        }}
                        onBlur={() => touch("vetoMaps")}
                        error={shownProblem("vetoMaps")}
                        data-testid="field-veto-maps"
                      />
                      <Field>
                        <span>
                          <Trans>Bans</Trans>
                        </span>
                        <Select
                          value={draft().vetoBans}
                          disabled={locked()}
                          data-testid="field-veto-bans"
                          onChange={(event) => {
                            set("vetoBans", Number(event.currentTarget.value));
                            touch("vetoBans");
                          }}
                        >
                          <For each={VETO_BAN_CHOICES}>
                            {(n) => (
                              <MenuItem value={String(n)}>
                                {n === 0
                                  ? t`No bans: pick only`
                                  : t`${plural(n, { one: "# ban in all", other: "# bans in all" })}`}
                              </MenuItem>
                            )}
                          </For>
                        </Select>
                        <small>
                          {t`${plural(draft().vetoMaps.length, { one: "# map", other: "# maps" })}. The side listed first in each match bans first, then the sides take turns.`}
                        </small>
                        {problemLine("vetoBans")}
                      </Field>
                    </FormGrid>
                  </Show>
                </Box>

                {/* where it shows in the server */}
                <Box>
                  <h2>
                    <Icon name="megaphone" size={18} />
                    <Trans>In this server</Trans>
                  </h2>
                  <FormGrid>
                    <Field>
                      <span>
                        <Trans>Announcement channel</Trans>
                      </span>
                      <Select
                        value={draft().announceChannel ?? ""}
                        data-testid="field-announce"
                        onChange={(event) =>
                          set(
                            "announceChannel",
                            event.currentTarget.value || undefined,
                          )
                        }
                      >
                        <MenuItem value="">{t`No announcements`}</MenuItem>
                        <For each={textChannels()}>
                          {(channel) => (
                            <MenuItem value={String(channel.id)}>
                              #{channel.name}
                            </MenuItem>
                          )}
                        </For>
                      </Select>
                      <small>
                        <Trans>
                          Registration opening, the start, results and the
                          champion are posted here.
                        </Trans>
                      </small>
                    </Field>
                    <Field>
                      <span>
                        <Trans>Role for participants</Trans>
                      </span>
                      <Select
                        value={draft().participantRole ?? ""}
                        onChange={(event) =>
                          set(
                            "participantRole",
                            event.currentTarget.value || undefined,
                          )
                        }
                      >
                        <MenuItem value="">{t`No role`}</MenuItem>
                        <For each={roles()}>
                          {(role) => (
                            <MenuItem value={String(role.id)}>
                              {role.name}
                            </MenuItem>
                          )}
                        </For>
                      </Select>
                    </Field>
                    <Field>
                      <span>
                        <Trans>Role for the champion</Trans>
                      </span>
                      <Select
                        value={draft().championRole ?? ""}
                        onChange={(event) =>
                          set(
                            "championRole",
                            event.currentTarget.value || undefined,
                          )
                        }
                      >
                        <MenuItem value="">{t`No role`}</MenuItem>
                        <For each={roles()}>
                          {(role) => (
                            <MenuItem value={String(role.id)}>
                              {role.name}
                            </MenuItem>
                          )}
                        </For>
                      </Select>
                    </Field>
                  </FormGrid>
                  {row(
                    t`List on Discover`,
                    t`Anyone on Zrzur can find it in Discover → Tournaments.`,
                    () => draft().public,
                    (value) => {
                      publicChosen = true;
                      set("public", value);
                    },
                    "field-public",
                  )}
                  <Show when={perks().tournament_match_rooms === false}>
                    <LockedLine>
                      <Note>
                        <Trans>
                          Automatic match rooms (a private text and voice
                          channel for every match) come with level 3.
                        </Trans>
                      </Note>
                      <LevelLock server={props.server} />
                    </LockedLine>
                  </Show>
                  <Show
                    when={
                      belowTop() &&
                      perks().tournament_featured === false &&
                      draft().public
                    }
                  >
                    <LockedLine>
                      <Note>
                        <Trans>
                          Listed on Discover. A place in Discover's featured row
                          comes with level 3.
                        </Trans>
                      </Note>
                      <LevelLock server={props.server} />
                    </LockedLine>
                  </Show>
                </Box>

                {/* the commentary room */}
                <Box>
                  <h2>
                    <Icon name="microphone" size={18} />
                    <Trans>Commentary room</Trans>
                  </h2>
                  {row(
                    t`Live commentary`,
                    t`A voice room where commentators talk over the matches. Everyone else listens without a microphone and reacts in the room's chat.`,
                    () => draft().commentary,
                    (value) => set("commentary", value),
                    "field-commentary",
                  )}
                  <Show when={draft().commentary}>
                    <MemberPicker
                      server={props.server}
                      label={t`Commentators`}
                      value={draft().commentators}
                      onChange={(ids) => set("commentators", ids)}
                      max={commentators().max ?? LIMITS.commentators}
                      testId="field-commentators"
                    />
                    <LimitHint {...commentators()} server={props.server} />
                    {problemLine("commentators")}
                    <Show when={listeners().max !== undefined}>
                      <Note>
                        {t`The room holds ${plural(listeners().max!, { one: "# listener", other: "# listeners" })}.`}{" "}
                        <Show when={listeners().raised}>
                          <Show when={listeners().top}>
                            {t`${labels.number(listeners().top!)} with Level 3.`}
                          </Show>{" "}
                          <LevelLock server={props.server} />
                        </Show>
                      </Note>
                    </Show>
                    <Note>
                      <Trans>
                        Commentators can share their screen to show the game.
                      </Trans>
                    </Note>
                  </Show>
                </Box>

                <Show when={error()}>
                  <Problem role="alert" data-testid="form-error">
                    <TournamentError error={error()} server={props.server} />
                  </Problem>
                </Show>
                <Show when={tried() && !valid()}>
                  <Problem role="alert" data-testid="form-invalid">
                    <Trans>
                      Some fields need a look before it can be saved.
                    </Trans>
                  </Problem>
                </Show>

                <Bar>
                  <Show when={!props.editing}>
                    <Note data-testid="draft-note">
                      <Trans>
                        It stays a draft, seen by organisers only, until you
                        open registration or its opening time comes.
                      </Trans>
                    </Note>
                  </Show>
                  <Button
                    size="sm"
                    variant="text"
                    onPress={() => navigate(back())}
                  >
                    <Trans>Cancel</Trans>
                  </Button>
                  <Button
                    size="sm"
                    variant="filled"
                    isDisabled={pending() || uploading()}
                    data-testid="form-save"
                    onPress={() => void submit()}
                  >
                    {props.editing ? t`Save changes` : t`Create as draft`}
                  </Button>
                </Bar>
              </Stack>
            </form>
          </Show>
        </Show>
      </Body>
    </Page>
  );
}

const Stack = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px" },
});

// two by two: four formats make a square, no orphan on a row of its own
const Formats = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "10px",
    "@media (max-width: 560px)": { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

/** The format's drawing, in a tile at the card's start */
const Glyph = styled("span", {
  base: {
    gridArea: "glyph",
    alignSelf: "start",
    width: "44px",
    height: "44px",
    display: "grid !important",
    placeItems: "center",
    borderRadius: "var(--z-shape-control, 10px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    boxShadow:
      "inset 0 1px 0 color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    color: "var(--z-fg-secondary)",
    transition: "color 120ms ease, background 120ms ease",
  },
});

/** The chosen card's round mark at the top end corner */
const Mark = styled("span", {
  base: {
    position: "absolute",
    top: "12px",
    insetInlineEnd: "12px",
    width: "18px",
    height: "18px",
    display: "grid !important",
    placeItems: "center",
    borderRadius: "999px",
    border:
      "1.5px solid color-mix(in srgb, var(--z-fg-primary) 22%, transparent)",
    color: "transparent",
    "--z-icon-color": "currentColor",
  },
});

/**
 * One format to choose: its drawing in a tile, the name and one line, a
 * round mark at the corner that fills when chosen (owner, 2026-12-07: the
 * flat near-square cards looked unfinished)
 */
const FormatCard = styled("button", {
  base: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "44px minmax(0, 1fr)",
    gridTemplateAreas: '"glyph name" "glyph text"',
    columnGap: "14px",
    rowGap: "4px",
    alignContent: "start",
    padding: "14px",
    paddingInlineEnd: "40px",
    minHeight: "76px",
    borderRadius: "var(--z-shape-inner, 12px)",
    border: "1px solid var(--z-field-border, var(--z-border-subtle))",
    background: "var(--z-field-bg, var(--z-bg-input))",
    color: "var(--z-fg-primary)",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    transition:
      "border-color 120ms ease, background 120ms ease, box-shadow 120ms ease",
    "& > span:not([aria-hidden]):not(:first-child)": {
      gridArea: "name",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      minWidth: 0,
    },
    "& strong": { fontSize: "14px", lineHeight: "20px", fontWeight: 650 },
    "& small": {
      gridArea: "text",
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
      lineHeight: "17px",
    },
    _hover: {
      borderColor: "var(--z-field-border-hover, var(--z-border-strong))",
      "& > span:first-child": { color: "var(--z-fg-primary)" },
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&[aria-checked=true]": {
      borderColor: "var(--z-accent)",
      background:
        "color-mix(in srgb, var(--z-accent) 6%, var(--z-field-bg, var(--z-bg-input)))",
      boxShadow: "0 0 0 1px var(--z-accent)",
      "& > span:first-child": {
        color: "var(--z-accent-text, var(--z-accent))",
        background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
      },
      "& > span[aria-hidden]": {
        borderColor: "var(--z-accent)",
        background: "var(--z-accent)",
        color: "#FFFFFF",
      },
    },
    "&[aria-disabled=true]": { cursor: "not-allowed", opacity: 0.7 },
  },
});

const SwitchRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    "& > div": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    "& strong": { fontSize: "14px", fontWeight: 600 },
  },
});

const IconRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
});

/** A question, its switch and its remove button: one 44 px row (§1) */
const QuestionRow = styled(ControlRow, {
  base: {
    "& > label": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      minHeight: "var(--z-control-xl, 44px)",
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
    },
    // the remove button keeps a 44 px target; its icon meets the end edge
    // like the fields above it
    "& > button:last-child": {
      width: "44px",
      minWidth: "44px",
      paddingInline: 0,
      justifyContent: "flex-end",
    },
    _phone: {
      "& > label": { flex: "1 1 auto" },
      "& > button": { flex: "none" },
    },
  },
});

/** A switch row, then what unlocks it: the row keeps the whole width */
const LockedLine = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: "8px",
  },
});

/** The game field and its 44 px picture tile */
const GameRow = styled(ControlRow, {
  base: {
    _phone: { "& > :not(:first-child)": { flex: "none" } },
  },
});

/** The draft note at the start, the buttons at the end */
const Bar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: "8px",
    "& > p, & > div:first-child": {
      flex: "1 1 260px",
      minWidth: 0,
      margin: 0,
    },
  },
});
