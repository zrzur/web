import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/solid/macro";

import { useRegionName } from "@revolt/app/interface/regionNames";

import type { BracketPart, RoundName } from "./bracketLayout";
import {
  type MatchDecided,
  type MatchStatus,
  type Participant,
  type ParticipantStatus,
  type Stamp,
  type Tournament,
  type TournamentFormat,
  type TournamentStatus,
  type VetoAction,
  stampMs,
} from "./tournamentApi";
import {
  type DraftProblem,
  clock,
  countdown,
  keepTimeTogether,
} from "./tournamentRules";

/**
 * Every word of the feature that names a value of the API, in the reader's
 * language; one place, so a status reads the same on every page.
 */
/** Tone of an entry's status: how it reads at a glance (layout spec §6) */
export function entryToneOf(status: string) {
  switch (status) {
    case "Registered":
    case "CheckedIn":
      return "success";
    case "Pending":
    case "Waitlisted":
      return "warning";
    case "Disqualified":
      return "danger";
    default:
      // eliminated, withdrawn: over, not wrong
      return "quiet";
  }
}

export function useTournamentLabels() {
  const { t, i18n } = useLingui();

  const format = (value: TournamentFormat) =>
    ({
      SingleElimination: t`Single elimination`,
      DoubleElimination: t`Double elimination`,
      RoundRobin: t`League (round robin)`,
      GroupsKnockout: t`Groups, then knockout`,
    })[value] ?? value;

  const region = useRegionName();

  const status = (value: TournamentStatus) =>
    ({
      Draft: t({ message: "Draft", context: "tournament status" }),
      Registration: t`Registration open`,
      CheckIn: t`Check-in`,
      Running: t({ message: "Live", context: "tournament status" }),
      Finished: t({ message: "Finished", context: "tournament status" }),
      Cancelled: t({ message: "Cancelled", context: "tournament status" }),
    })[value] ?? value;

  const participantStatus = (value: ParticipantStatus) =>
    ({
      Pending: t({
        message: "Waiting for approval",
        context: "tournament entry",
      }),
      Registered: t({ message: "Registered", context: "tournament entry" }),
      Waitlisted: t({
        message: "On the waitlist",
        context: "tournament entry",
      }),
      CheckedIn: t({ message: "Checked in", context: "tournament entry" }),
      Eliminated: t({ message: "Eliminated", context: "tournament entry" }),
      Disqualified: t({ message: "Disqualified", context: "tournament entry" }),
      Withdrawn: t({ message: "Withdrawn", context: "tournament entry" }),
    })[value] ?? value;

  const matchStatus = (value: MatchStatus) =>
    ({
      Pending: t({ message: "Waiting", context: "tournament match" }),
      Ready: t({ message: "Ready", context: "tournament match" }),
      Running: t({ message: "Playing", context: "tournament match" }),
      Disputed: t({ message: "Disputed", context: "tournament match" }),
      Done: t({ message: "Done", context: "tournament match" }),
    })[value] ?? value;

  const decided = (value: MatchDecided) =>
    ({
      Agreed: t`Both sides agreed`,
      Referee: t`Set by a referee`,
      NoShow: t`No-show`,
      Bye: t({ message: "Bye", context: "tournament match" }),
      Disqualified: t({
        message: "Disqualification",
        context: "tournament match",
      }),
    })[value] ?? value;

  const part = (value: BracketPart) => {
    switch (value.kind) {
      case "Winners":
        return t`Winners' bracket`;
      case "Losers":
        return t`Losers' bracket`;
      case "GrandFinal":
        return t`Grand final`;
      case "League":
        return t`League`;
      case "Group": {
        const letter = String.fromCharCode(65 + (value.index % 26));
        return t`Group ${letter}`;
      }
    }
  };

  const round = (value: RoundName) => {
    switch (value.kind) {
      case "final":
        return t({ message: "Final", context: "tournament round" });
      case "semi":
        return t`Semi-finals`;
      case "quarter":
        return t`Quarter-finals`;
      case "round": {
        const number = value.number;
        return t`Round ${number}`;
      }
    }
  };

  const problem = (value: DraftProblem) =>
    ({
      name: t`Give the tournament a name.`,
      nameLong: t`The name can be 64 characters at most.`,
      game: t`Say which game is played.`,
      gameLong: t`The game's name can be 48 characters at most.`,
      teamSize: t`A team has 1 to 10 players.`,
      maxParticipants: t`Between 2 and 1024 places.`,
      closesBeforeOpens: t`Registration has to close after it opens.`,
      startsBeforeCloses: t`The tournament can't start before registration closes.`,
      checkin: t`Check-in is off, or 5 to 180 minutes.`,
      groups: t`2 to 32 groups.`,
      groupsTooMany: t`Every group needs at least two places.`,
      advance: t`1 to 4 go on from each group.`,
      rules: t`The rules can be 4000 characters at most.`,
      prize: t`The prize can be 200 characters at most.`,
      accountAge: t`0 to 3650 days.`,
      noShow: t`5 to 60 minutes.`,
      commentators: t`Name one or two commentators.`,
      questions: t`Up to 5 questions, each with a label of 48 characters at most.`,
      rulesAcceptance: t`Write the rules first: players can't accept empty rules.`,
      vetoMaps: t`2 to 15 maps, each named once, 32 characters at most.`,
      vetoBans: t`Too many bans: after them every game of the longest series still needs a map.`,
      roundDays: t`A round lasts 1 to 14 days.`,
    })[value];

  const vetoAction = (value: VetoAction) =>
    ({
      Ban: t({ message: "Banned", context: "map veto" }),
      Pick: t({ message: "Picked", context: "map veto" }),
      Decider: t({ message: "Decider", context: "map veto" }),
    })[value] ?? value;

  /**
   * A moment in the reader's language: "Sat, 14 Dec, 20:00". The time stays
   * on one line («7:00 م» broke between the time and its period)
   */
  const when = (value?: Stamp | null, withYear = false) => {
    const ms = stampMs(value);
    if (Number.isNaN(ms)) return "";
    return keepTimeTogether(
      new Intl.DateTimeFormat(i18n().locale, {
        weekday: "short",
        day: "numeric",
        month: "short",
        ...(withYear ? { year: "numeric" } : {}),
        hour: "numeric",
        minute: "2-digit",
      }).formatToParts(new Date(ms)),
    );
  };

  /** Only the day: "Mon, Dec 14" (the year when it is not this year) */
  const day = (value?: Stamp | null) => {
    const ms = stampMs(value);
    if (Number.isNaN(ms)) return "";
    const date = new Date(ms);
    return new Intl.DateTimeFormat(i18n().locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(date.getFullYear() !== new Date().getFullYear()
        ? { year: "numeric" }
        : {}),
    }).format(date);
  };

  /** Only the time: "8:00 PM", on one line */
  const time = (value?: Stamp | null) => {
    const ms = stampMs(value);
    if (Number.isNaN(ms)) return "";
    return keepTimeTogether(
      new Intl.DateTimeFormat(i18n().locale, {
        hour: "numeric",
        minute: "2-digit",
      }).formatToParts(new Date(ms)),
    );
  };

  /**
   * From one moment to another, the day said once when it is the same day:
   * "Mon, Dec 7, 2:44 – 5:43 PM". A date never breaks inside itself; the
   * line may only break at the dash
   */
  const range = (from?: Stamp | null, to?: Stamp | null) => {
    const a = stampMs(from);
    const b = stampMs(to);
    if (Number.isNaN(a) || Number.isNaN(b)) return when(from) || when(to);
    const format = new Intl.DateTimeFormat(i18n().locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    if (typeof format.formatRangeToParts !== "function")
      return `${when(from)} – ${when(to)}`;
    return format
      .formatRangeToParts(new Date(a), new Date(b))
      .map((part) =>
        part.source === "shared" && /[–-]/.test(part.value)
          ? part.value
          : part.value.replace(/\s/g, " "),
      )
      .join("");
  };

  /** A countdown with the days in words: "7 days 09:50", «7 أيام 09:50» */
  const countdownText = (ms: number) => {
    const { days } = countdown(ms);
    const time = clock(ms);
    if (days <= 0) return time;
    return t`${plural(days, { one: "# day", other: "# days" })} ${time}`;
  };

  /** The reader's time zone, as times on the page are in it: "GMT+1" */
  const zone = () => {
    const short = new Intl.DateTimeFormat(i18n().locale, {
      timeZoneName: "short",
    })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value;
    const name = short ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    return t`Your time (${name})`;
  };

  /**
   * An entry's status as people read it, with its chip tone
   * (tournaments-layout.md §6): the champion says so; a team that is still
   * filling up says that, not "waiting for approval", unless the
   * organisers do approve entries
   */
  const entryStatus = (
    entry: Pick<Participant, "_id" | "status" | "members">,
    tournament: Pick<
      Tournament,
      "champion" | "status" | "team_size" | "eligibility"
    >,
    /** The reader's own entry: said to them ("You checked in") */
    own = false,
  ): { label: string; tone: string } => {
    if (tournament.champion && tournament.champion === entry._id)
      return { label: t`Champion`, tone: "champion" };
    if (entry.status === "Pending") {
      const incomplete =
        tournament.team_size > 1 &&
        (entry.members?.length ?? 0) < tournament.team_size;
      if (incomplete && !tournament.eligibility?.approval_required)
        return {
          label: t({
            message: "Team not complete",
            context: "tournament entry",
          }),
          tone: "warning",
        };
    }
    // while it is played an entry not knocked out is still in it
    if (
      tournament.status === "Running" &&
      ["Registered", "CheckedIn"].includes(entry.status)
    )
      return {
        label: t({ message: "Still in", context: "tournament entry" }),
        tone: "success",
      };
    // after the finish an entry still in it ended there, without losing
    if (
      tournament.status === "Finished" &&
      ["Registered", "CheckedIn"].includes(entry.status)
    )
      return {
        label: t({ message: "Finished", context: "tournament entry" }),
        tone: "quiet",
      };
    if (own && entry.status === "CheckedIn")
      return {
        label:
          tournament.team_size > 1
            ? t({
                message: "Checked in",
                context: "your team's tournament entry",
              })
            : t({ message: "Checked in", context: "your tournament entry" }),
        tone: entryToneOf(entry.status),
      };
    return {
      label: participantStatus(entry.status),
      tone: entryToneOf(entry.status),
    };
  };

  /** A number in the reader's digits */
  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale).format(value);

  return {
    format,
    region,
    status,
    participantStatus,
    entryStatus,
    matchStatus,
    decided,
    part,
    round,
    problem,
    vetoAction,
    when,
    day,
    time,
    range,
    countdown: countdownText,
    zone,
    number,
  };
}

export type TournamentLabels = ReturnType<typeof useTournamentLabels>;
