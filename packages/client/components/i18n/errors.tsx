import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { API } from "@zrzur/sdk/solid";
import { createMemo, Match, Show, Switch } from "solid-js";
import {
  cooldownMinutes,
  notEnoughWings,
  tagCooldown,
} from "../client/serverTags";
import { sizeText, teamLevelWings } from "../client/teams";

const RE_BREAK = /\s*\n\s*/g;

function cleanError(
  error: unknown,
): { type?: never } | { message?: never } | string | undefined {
  // Attempt to parse the incoming error as JSON if it is a string,
  // as some errors (e.g on login) are sent to this function as a string,
  // which then causes the error message to be unlocalised and unhelpful.
  if (typeof error === "string") {
    try {
      return JSON.parse(error);
    } catch {
      // Ignore JSON parse errors
      return error;
    }
  }

  return error as { type?: never } | { message?: never } | undefined;
}

/** Errors whose message names a number the server sends as `max` */
const LIMIT_TYPES = new Set([
  "TooManyAttachments",
  "TooManyReplies",
  "TooManyCommunityItems",
  "TooManyCommands",
  "TooManySupercharges",
  "TooManyRoles",
]);

/** One entry of `fields` in a `FailedValidation` answer */
type ValidationProblem = {
  field: string;
  rule: string;
  min?: number;
  max?: number;
};

/** What the library behind `FailedValidation` prints; older servers sent it */
const RAW_VALIDATOR_TEXT =
  /Validation error:|\[\s*\{\s*"(code|message|params)"/;

const TRANSLATED = Symbol("zrzur.translatedError");

/**
 * An error whose message is already in the reader's language (built with
 * `t`). Only these are shown as written; the text of any other Error is
 * technical and goes under "Details".
 * @param message Plain words for the reader
 * @param cause What went wrong underneath (e.g. the server's answer): its
 * technical part goes under "Details"
 */
export function translatedError(message: string, cause?: unknown): Error {
  const error =
    cause === undefined ? new Error(message) : new Error(message, { cause });
  (error as unknown as Record<symbol, boolean>)[TRANSLATED] = true;
  return error;
}

function isTranslatedMessage(error: unknown): error is Error {
  return (
    error instanceof Error &&
    (error as unknown as Record<symbol, boolean>)[TRANSLATED] === true
  );
}

/**
 * A failed account link (`LinkedAccountTaken`, `LinkedSignInFailed`,
 * `LinkedServiceFailed`), worded with the service's name; any other error
 * goes on as it is
 */
export function useLinkedServiceError() {
  const { t } = useLingui();
  const message = (type: unknown, service: string) => {
    switch (type) {
      case "LinkedAccountTaken":
        return t`This ${service} account is already linked to another Zrzur account.`;
      case "LinkedSignInFailed":
        return t`${service} could not confirm the sign-in. Start again from Settings.`;
      case "LinkedServiceFailed":
        return t`${service} did not answer. Try again in a few minutes.`;
      default:
        return undefined;
    }
  };
  return (error: unknown, service: string): unknown => {
    const text = message(
      (cleanError(error) as { type?: unknown } | undefined)?.type,
      service,
    );
    return text === undefined ? error : translatedError(text, error);
  };
}

/** fetch() rejects with a TypeError when the server can't be reached */
function isNetworkFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  // a TypeError, or the exact texts browsers give for an unreachable server;
  // other Errors that merely mention "fetch" are not network failures
  return (
    error instanceof TypeError ||
    /^(failed to fetch|load failed|networkerror when attempting to fetch resource\.?)$/i.test(
      error.message.trim(),
    )
  );
}

/**
 * Translate any error
 */
export function useError() {
  const { t, i18n } = useLingui();

  /** The name people know a field by; other fields go without one */
  const fieldName = (field: string): string | undefined => {
    switch (field.split(/[.[]/)[0]) {
      case "statement":
      case "description":
        return t`Description`;
      case "name":
      case "display_name":
        return t`Name`;
      case "website":
        return t`Website`;
      case "support":
        return t`Support link`;
      case "privacy_policy_url":
        return t`Privacy policy link`;
      case "terms_of_service_url":
        return t`Terms of service link`;
      case "reason":
      case "public_reason":
        return t`Reason`;
      case "subject":
        return t`Subject`;
      case "body":
      case "content":
      case "text":
        return t`Message`;
      case "email":
        return t`Email`;
      case "password":
        return t`Password`;
      default:
        return undefined;
    }
  };

  /**
   * Why the server refused a ticket action, in the reader's language: the
   * server says it in one plain English line (`error`)
   */
  const ticketReason = (error: unknown): string | undefined => {
    switch (error) {
      case "tickets are off in this server":
        return t`Tickets are off in this server.`;
      case "you have as many tickets open as this server allows":
        return t`You already have an open ticket. Close it before you open another.`;
      case "the member has as many tickets open as this server allows: close one of theirs first":
        return t`This member already has as many tickets open as this server allows. Close one of theirs first.`;
      case "only some roles open tickets in this server":
        return t`Only some roles can open tickets in this server.`;
      case "choose what the ticket is about":
        return t`Choose what the ticket is about.`;
      case "this kind of ticket is not in this server":
        return t`This kind of ticket no longer exists in this server.`;
      case "the member who opened this ticket left the server":
        return t`The member who opened this ticket has left the server.`;
      case "only the opener and the ticket staff do this":
        return t`Only the member who opened the ticket and the ticket team can do this.`;
      case "only the ticket staff close tickets in this server":
        return t`Only the ticket team can close tickets in this server.`;
      case "only the ticket staff delete tickets":
        return t`Only the ticket team can delete tickets.`;
      case "close the ticket first":
        return t`Close the ticket before you delete it.`;
      case "this ticket is closed":
        return t`This ticket is closed.`;
      case "someone else has taken this ticket":
        return t`Someone else from the team has taken this ticket.`;
      case "the one who opened a ticket does not take it: the team does":
        return t`The member who opened the ticket can't take it: the team does.`;
      case "the team reminds the member: the opener has nothing to remind":
        return t`Only the team sends reminders to the member.`;
      case "a server has at most 10 ticket panels":
        return t`A server has at most 10 ticket panels.`;
      case "a server has at most 10 ticket rooms":
        return t`A server has at most 10 ticket rooms.`;
      case "at most 10 roles may open tickets":
        return t`At most 10 roles can open tickets.`;
      case "a member has at most 5 tickets open and opens at most 10 an hour":
        return t`A member can have at most 5 tickets open and open at most 10 an hour.`;
      case "the name of a ticket's channel is at most 32 characters":
        return t`A ticket room's name is at most 32 characters.`;
      case "a ticket type's emoji is at most 32 characters, its line at most 100":
        return t`A kind's emoji is at most 32 characters and its description at most 100.`;
      case "a design needs at least one block":
        return t`A designed message needs at least one block.`;
      case "connect a ticket bot to use buttons and menus of your own":
        return t`Connect a ticket bot to use buttons and menus of your own.`;
      case "the ticket bot is a bot that is in this server":
        return t`The ticket bot must be a bot in this server.`;
      case "this ticket action does not belong here":
      case "a ticket's menu lists ticket actions":
      case "a panel's menu lists the server's kinds of ticket":
        return t`A button or menu in this message doesn't fit here. Check its actions.`;
      case "a ticket message has no form fields and no attached files":
      case "a message holds buttons and menus; text inputs and choices belong in a form":
        return t`Text inputs, choices and files belong in a form, not in a message.`;
      case "a ticket form has no file uploads: members attach files in the ticket":
        return t`A ticket form has no file uploads: members attach files in the ticket.`;
      default:
        return undefined;
    }
  };

  /** What a field needs, in the reader's language */
  const fieldRule = ({ rule, min, max }: ValidationProblem) => {
    const bounded = rule === "length" || rule === "range";
    switch (bounded && min === max && min !== undefined ? "exact" : rule) {
      case "exact":
        return rule === "length"
          ? t`Exactly ${min} characters.`
          : t`Exactly ${min}.`;
      case "length":
        if (min !== undefined && max !== undefined)
          return t`Between ${min} and ${max} characters.`;
        if (min !== undefined) return t`At least ${min} characters.`;
        if (max !== undefined) return t`At most ${max} characters.`;
        return undefined;
      case "range":
        if (min !== undefined && max !== undefined)
          return t`Between ${min} and ${max}.`;
        if (min !== undefined) return t`At least ${min}.`;
        if (max !== undefined) return t`At most ${max}.`;
        return undefined;
      case "count":
        return max !== undefined ? t`At most ${max} items.` : undefined;
      case "https":
        return t`Use a link that starts with https://`;
      case "required":
        return t`This can't be empty.`;
      case "format":
        return t`This doesn't have the right format.`;
      case "taken":
        return t`This is already in use.`;
      case "per_day":
        return max !== undefined
          ? t`You've reached today's limit of ${max}. Try again tomorrow.`
          : undefined;
      case "image":
        return t`This image can't be used. Check its size, frames and length.`;
      case "adult":
        return t`Only people who declared they are 18 or over can be creators.`;
      // the creator rank asks for 16 since 2026-11-30
      case "age16":
        return t`Only people who declared they are 16 or over can be creators.`;
      case "blocked":
        return t`This uses a name that isn't allowed: Zrzur's own, a staff title or another brand.`;
      default:
        return undefined;
    }
  };

  /** The first field problem of a `FailedValidation`, in plain words */
  const validationMessage = (problems: unknown): string | undefined => {
    const first = Array.isArray(problems)
      ? (problems[0] as ValidationProblem | undefined)
      : undefined;
    if (!first || typeof first.field !== "string") return undefined;
    // a refused username says what a username may hold: «باسل الخطيب» (a
    // space) and «بَاسِل» (vowel marks) were refused with "wrong format" only
    if (first.field === "username" && first.rule === "format")
      return t`Usernames take letters, digits and _ . - only, with no spaces or vowel marks.`;
    const rule = fieldRule(first);
    if (!rule) return undefined;
    const name = fieldName(first.field);
    return name ? `${name}: ${rule}` : rule;
  };

  return (error: unknown, context?: string) => {
    error = cleanError(error);

    // rate limited: the API answers 429 with { retry_after } in milliseconds.
    // The SDK's ApiError calls an untyped body type "Unknown" and also has
    // `retryAfter`; a 429 with a real type (InSlowmode…) has its own words.
    const rate = error as
      | { retry_after?: unknown; retryAfter?: unknown; type?: unknown }
      | undefined;
    const retryAfter = rate?.retry_after ?? rate?.retryAfter;
    if (
      typeof retryAfter === "number" &&
      (typeof rate?.type !== "string" || rate.type === "Unknown")
    ) {
      const seconds = Math.max(1, Math.ceil(retryAfter / 1000));
      return t`That was a lot at once. ${plural(seconds, {
        one: "Try again in # second.",
        other: "Try again in # seconds.",
      })}`;
    }

    // handle Revolt API errors
    if (
      (error as { type?: never } | undefined)?.type &&
      typeof (error as { type: never }).type === "string"
    ) {
      const err = error as API.Error;

      // Zrzur errors are not in the generated API types yet
      // said on this device, never by the server (e2ee/sendError.ts)
      if ((err.type as string) === "E2eeTextOnly") {
        return t`This chat is end-to-end encrypted. Only text can be sent here.`;
      }
      if ((err.type as string) === "TooManyBotCreations") {
        const { max, resets_at, days } = err as unknown as {
          max?: number;
          resets_at?: number;
          days?: number;
        };
        if (days === 1) {
          const limit = max ?? 2;
          return t`You've made ${limit} bots today, the most for one day. Try again tomorrow.`;
        }
        const limit = max ?? 5;
        if (typeof resets_at === "number") {
          const date = new Date(resets_at).toLocaleDateString(i18n().locale, {
            dateStyle: "long",
          });
          return t`You've reached the limit of ${limit} new bots a week. You can make another on ${date}.`;
        }
        return t`You've reached the limit of ${limit} new bots a week. Each one counts for 7 days, then you can make another.`;
      }
      if ((err.type as string) === "TooManyServerCreations") {
        const { max, days, resets_at } = err as unknown as {
          max?: number;
          days?: number;
          resets_at?: number;
        };
        if (days === 1)
          return t`You've made ${max} servers today, the most for one day. Try again tomorrow.`;
        if (typeof resets_at === "number") {
          const date = new Date(resets_at).toLocaleDateString(i18n().locale, {
            dateStyle: "long",
          });
          return t`You've made ${max} servers this week, the most for one week. You can make another on ${date}.`;
        }
        return t`You've made ${max} servers this week, the most for one week. Try again in a few days.`;
      }
      if ((err.type as string) === "TooManyOwnedServers") {
        const { max } = err as unknown as { max?: number };
        return t`You own ${max} servers, the most one person can own. Delete one or give it to someone else first.`;
      }
      if ((err.type as string) === "TooManyFriends") {
        const { max } = err as unknown as { max?: number };
        return t`You have ${max} friends, the most one person can have. Remove a friend first.`;
      }
      if ((err.type as string) === "FriendHasTooManyFriends") {
        const { max } = err as unknown as { max?: number };
        return t`They have ${max} friends already, the most one person can have.`;
      }
      if ((err.type as string) === "TooManyInvites") {
        const { max } = err as unknown as { max?: number };
        return t`This server has ${max} invite links already. Delete an old one first.`;
      }
      if ((err.type as string) === "TooManyCategories") {
        const { max } = err as unknown as { max?: number };
        return t`This server has ${max} categories already, the most it can have.`;
      }
      if ((err.type as string) === "TooManyCategoryChannels") {
        const { max } = err as unknown as { max?: number };
        return t`This category has ${max} channels already. Put the channel in another category.`;
      }
      if ((err.type as string) === "TooManyReminders") {
        const { max } = err as unknown as { max?: number };
        return t`You have ${max} reminders waiting already. Cancel one first.`;
      }
      if ((err.type as string) === "TooManyScheduledMessages") {
        const { max } = err as unknown as { max?: number };
        return t`You have reached the limit of ${max} scheduled messages. Cancel one or try again later.`;
      }
      if ((err.type as string) === "CommunityDailyLimit") {
        const { max } = err as unknown as { max?: number };
        return t`You can share ${max} new designs a day. Try again tomorrow.`;
      }
      if ((err.type as string) === "TooManySavedMessages") {
        const { max } = err as unknown as { max?: number };
        return t`Your saved list is full (${max} messages). Remove one first.`;
      }
      if ((err.type as string) === "MissingPlatformPermission") {
        return t`Only verified creators and Zrzur staff can do this.`;
      }
      if ((err.type as string) === "ProfileTextFiltered") {
        const category = (err as { category?: string }).category;
        const reason =
          category === "Harassment"
            ? t`It looks like harassment.`
            : category === "HateOrThreats"
              ? t`It looks like hate or a threat.`
              : category === "SexualContent"
                ? t`It looks like sexual content.`
                : category === "Spam"
                  ? t`It looks like spam.`
                  : t`It breaks the rules.`;
        return t`Our automatic filter stopped this. ${reason} If you think this is a mistake, ask for a review through Support.`;
      }
      if ((err.type as string) === "CommunityItemConflict") {
        return t`Someone else changed this design first. Reload and try again.`;
      }
      if ((err.type as string) === "AgeRequirementNotMet") {
        return t`Sorry, Zrzur is only for people aged 16 and older.`;
      }
      if ((err.type as string) === "AgeNotDeclared") {
        return t`Add your month and year of birth to continue.`;
      }
      if ((err.type as string) === "AgeChangeNotAllowed") {
        return t`Your age can't be changed this way. If it is wrong, write to privacy@zrzur.com.`;
      }
      // server applications (proposal 0011)
      {
        const app = err as unknown as {
          type: string;
          reason?: string;
          field?: string;
          until?: string;
          level?: number;
          feature?: string;
        };
        if (app.type === "ApplicationsDisabled")
          return t`Applications are off in this server.`;
        if (app.type === "ApplicationConflict") {
          switch (app.reason) {
            case "form_closed":
              return t`This form is closed for now.`;
            case "already_pending":
              return t`You already have an application waiting with this form.`;
            case "form_full":
              return t`This form has too many applications waiting. Try again later.`;
            case "not_pending":
              return t`This application was already decided or withdrawn.`;
            case "not_a_member":
              return t`The applicant is not in the server any more.`;
            case "own_application":
              return t`You can't decide your own application.`;
          }
          return t`This application changed meanwhile. Reload and try again.`;
        }
        if (app.type === "ApplicationIneligible") {
          switch (app.reason) {
            case "account_age":
              return t`Your account is too new to apply with this form.`;
            case "member_age":
              return t`You haven't been in this server long enough to apply.`;
            case "roles":
              return t`This form is only for members with certain roles.`;
            case "cooldown": {
              const at = app.until ? new Date(app.until) : undefined;
              if (at && !Number.isNaN(at.getTime())) {
                const date = at.toLocaleDateString(i18n().locale, {
                  dateStyle: "long",
                });
                return t`You can apply with this form again on ${date}.`;
              }
              return t`You can't apply with this form again yet.`;
            }
            case "bot":
              return t`Bots can't apply.`;
            case "timed_out":
              return t`You can't apply while you are timed out.`;
          }
          return t`You can't apply with this form.`;
        }
        if (app.type === "ApplicationInvalid") {
          if (app.reason === "too_many")
            return t`That's more than a form allows.`;
          if (app.reason === "unknown_role" || app.reason === "managed_role")
            return t`One of the roles can't be used here.`;
          if (app.reason === "unknown_channel")
            return t`That channel is not in this server.`;
          if (app.reason === "too_long") return t`Some text is too long.`;
          return t`Something in the form isn't right. Check it and try again.`;
        }
        if (
          app.type === "LevelRequired" &&
          app.feature?.startsWith("application_")
        )
          return t`This needs Wings Level ${app.level ?? 3} on this server.`;
        if (
          app.type === "MissingPermission" &&
          (err as unknown as { permission?: string }).permission ===
            "ApplicationReviewer"
        )
          return t`Only the reviewers of this form do this.`;
      }
      // "Copy a server setup": the dialog words these itself; these lines
      // are for anywhere else the errors may surface
      if ((err.type as string) === "MediaBlocked") {
        return t`This file was removed earlier for breaking the rules and can't be uploaded again. This was checked automatically; if you think it's a mistake, contact support.`;
      }
      if ((err.type as string) === "ImportInvalid") {
        return t`This is not a complete server template. Copy the whole text and paste it again.`;
      }
      if ((err.type as string) === "ImportTemplateNotFound") {
        return t`This template link does not work any more. Generate a new one in Discord and paste it again.`;
      }
      if ((err.type as string) === "ImportSourceUnavailable") {
        return t`Zrzur can't read the link from Discord right now. Paste the template text instead.`;
      }
      if ((err.type as string) === "ImportTargetNotEmpty") {
        return t`This server already has channels or roles. Copy the setup into a new server.`;
      }
      // server tags (proposal 0025); the settings page says more
      if ((err.type as string) === "ServerTagInvalid") {
        return t`This tag can't be used. Try other characters.`;
      }
      if ((err.type as string) === "ServerTagCooldown") {
        const wait = tagCooldown(err) ?? 0;
        return t`You changed the tag recently. You can change it again in ${cooldownMinutes(wait)} min.`;
      }
      if ((err.type as string) === "NotEnoughWings") {
        const wings = notEnoughWings(err) ?? { needed: 0, free: 0 };
        return wings.needed === 1
          ? t`This needs 1 Wing. The server has ${wings.free} free.`
          : t`This needs ${wings.needed} Wings. The server has ${wings.free} free.`;
      }
      if ((err.type as string) === "PerkRequired") {
        return t`Turn this on in the server's Wings settings first.`;
      }
      if ((err.type as string) === "VanityUnavailable") {
        return t`This server needs a higher Wings level for a custom link.`;
      }
      if ((err.type as string) === "VanityNotEligible") {
        const { missing, min_members, min_messages, min_authors, days } =
          err as unknown as {
            missing?: string;
            min_members?: number;
            min_messages?: number;
            min_authors?: number;
            days?: number;
          };
        const members = min_members ?? 1000;
        const messages = min_messages ?? 100;
        const authors = min_authors ?? 20;
        const period = days ?? 30;
        if (missing === "Members")
          return t`This server needs at least ${members} members for a custom link.`;
        if (missing === "Activity")
          return t`This server needs to be more active for a custom link: ${messages} messages from ${authors} members in the last ${period} days.`;
        return t`A custom link needs at least ${members} members and an active server: ${messages} messages from ${authors} members in the last ${period} days.`;
      }
      if ((err.type as string) === "VanityTaken") {
        return t`Another server already uses this link name.`;
      }
      if ((err.type as string) === "VanityReserved") {
        return t`Use 3–32 letters, numbers or single hyphens. Some names are reserved.`;
      }
      if ((err.type as string) === "VanityPaused") {
        return t`This invite link is paused right now.`;
      }
      if ((err.type as string) === "AgeRestricted") {
        return t`This content is only for adults.`;
      }
      if ((err.type as string) === "PollEnded") {
        return t`This poll has ended. Its results are final.`;
      }
      if ((err.type as string) === "ForwardMatureContent") {
        return t`Messages from a mature channel can only be forwarded to another mature channel.`;
      }
      if ((err.type as string) === "DirectMessagesRestricted") {
        return t`This person's privacy settings don't let you message them. Try sending a friend request.`;
      }
      if ((err.type as string) === "FriendRequestsRestricted") {
        return t`This person's privacy settings don't let you send them a friend request.`;
      }
      if ((err.type as string) === "GroupInvitesRestricted") {
        return t`This person's privacy settings don't let you add them to group chats.`;
      }
      // the server's verification level (newer than the API types)
      if ((err.type as string) === "VerificationRequired") {
        const { requirement, wait_seconds } = err as unknown as {
          requirement?: string;
          wait_seconds?: number;
        };
        const minutes = Math.max(1, Math.ceil((wait_seconds ?? 60) / 60));
        if (requirement === "captcha")
          return t`You've sent a lot of requests in a short time. Wait a little, then try again.`;
        if (requirement === "email")
          return t`This server asks you to verify your email address before you talk here.`;
        if (requirement === "account_age")
          return t`This server asks for accounts older than 5 minutes. You can talk here in ${minutes} min.`;
        return t`New members can talk here 10 minutes after joining. You can talk in ${minutes} min.`;
      }
      if ((err.type as string) === "AutoModBlocked") {
        const { rule } = err as unknown as { rule?: string };
        // a rule may have no name: then the sentence ends, with no colon
        // left hanging (owner's screenshot, 2026-11-18)
        if (!rule?.trim())
          return t`This server's AutoMod blocked your message.`;
        return t`This server's AutoMod blocked your message: ${rule}`;
      }
      if ((err.type as string) === "BlockedLink") {
        return t`Zrzur Shield blocked this link: it is known for scams.`;
      }
      if ((err.type as string) === "RulesNotAccepted") {
        return t`Accept the server rules before you write here.`;
      }
      if ((err.type as string) === "InvitesPaused") {
        return t`This server paused new members for now. Try again later.`;
      }
      if ((err.type as string) === "ContactLimited") {
        const { until } = err as unknown as { until?: number };
        if (typeof until === "number") {
          const date = new Date(until)
            .toLocaleString(i18n().locale, {
              dateStyle: "medium",
              timeStyle: "short",
            })
            // one unit: the time never breaks away from its "AM"/"ص"
            .replace(/ /g, "\u00a0");
          return t`You sent too many message or friend requests in a short time, so new requests are paused until ${date}. Your friends and conversations still work. You can appeal in Settings > Reports & standing.`;
        }
        return t`You sent too many message or friend requests in a short time, so new requests are paused for a while. Your friends and conversations still work.`;
      }
      if ((err.type as string) === "DirectMessagesPaused") {
        return t`A server you share paused direct messages between members for now.`;
      }
      if ((err.type as string) === "OfficialAccount") {
        return t`You can't do this with an official account. To reply, open a ticket.`;
      }
      if ((err.type as string) === "MasqueradeNameTaken") {
        return t`That name belongs to someone in this server.`;
      }

      const fields = err as unknown as { max?: number; retry_after?: number };
      const max = fields.max ?? 0;
      const plain: Record<string, () => string> = {
        LabelMe: () => t`Something went wrong. Try again in a moment.`,
        UnknownUser: () => t`This person doesn't exist any more.`,
        NotFriends: () => t`You need to be friends with this person first.`,
        UnknownChannel: () => t`This channel doesn't exist any more.`,
        UnknownAttachment: () =>
          t`A file didn't finish uploading. Add it again and try once more.`,
        UnknownMessage: () => t`This message doesn't exist any more.`,
        CannotDeleteMessage: () => t`You can't delete this message.`,
        TooManyAttachments: () =>
          t`You can add up to ${max} files to one message.`,
        TooManyEmbeds: () => t`This message has too many embeds.`,
        TooManyReplies: () =>
          t`You can reply to up to ${max} messages at once.`,
        NotInGroup: () => t`You're not in this group any more.`,
        NotPinned: () => t`This message isn't pinned.`,
        InSlowmode: () =>
          t`Slow mode is on here. ${plural(
            Math.max(1, fields.retry_after ?? 1),
            {
              one: "You can write again in # second.",
              other: "You can write again in # seconds.",
            },
          )}`,
        CantCreateServers: () => t`Your account can't create servers.`,
        UnknownServer: () => t`This server doesn't exist any more.`,
        InvalidRole: () => t`This role doesn't exist any more.`,
        TooManyCommunityItems: () =>
          t`You can share up to ${max} designs. Remove one and try again.`,
        TooManyReports: () =>
          t`You've sent many reports today. Try again tomorrow.`,
        SafetyCaseConflict: () =>
          t`Someone else changed this case first. Reload and try again.`,
        UnknownApplication: () => t`This app doesn't exist any more.`,
        ApplicationNotInstalled: () => t`This app isn't added to the server.`,
        ApplicationOffline: () =>
          t`This app isn't answering right now. Try again later.`,
        SignedDeliveryRejected: () =>
          t`That address didn't pass the test. Check it and try again.`,
        UnknownCommand: () => t`This command doesn't exist any more.`,
        CommandAlreadyExists: () => t`A command with this name already exists.`,
        TooManyCommands: () => t`An app can have up to ${max} commands.`,
        UnknownInteraction: () => t`This action doesn't exist any more.`,
        InteractionExpired: () => t`This action has expired. Try it again.`,
        InteractionAlreadyAcknowledged: () =>
          t`This action has already been answered.`,
        TooManyFollowups: () => t`This action has too many replies.`,
        TooManySupercharges: () =>
          t`You've used all your Wings. You can give up to ${max}.`,
        GiftCodeUsed: () =>
          t`This gift link was redeemed already, or refunded.`,
        PromotionSlotsFull: () =>
          t`Every place is taken and the line is too long right now. Nothing was charged. Try again later.`,
        NotOnDiscover: () => t`This server has to be on Discover first.`,
        TooManyRoles: () => t`A server can have up to ${max} roles.`,
        IsBot: () => t`Bots can't do this.`,
        IsNotBot: () => t`Only bots can do this.`,
        MissingIntent: () => t`This bot isn't allowed to do this.`,
        BotNeedsVerification: () =>
          t`This bot needs to be verified before it can join more servers.`,
        BotNotVerified: () =>
          t`Only a verified bot can have an official server.`,
        BotNotInServer: () =>
          t`Add the bot to this server first, then try again.`,
        OfficialServerTaken: () =>
          t`This server is already the official server of another bot.`,
        NotPrivileged: () => t`Only Zrzur staff can do this.`,
        MfaRequired: () =>
          t`This admin action needs an authenticator app. Turn one on in Settings > My account, then try again.`,
        NotOwner: () => t`Only the owner can do this.`,
        IsElevated: () => t`You can't do this to someone with a higher role.`,
        InvalidOperation: () =>
          t`This can't be done right now. Check what you entered and try again.`,
        InvalidProperty: () =>
          t`Something you entered isn't valid. Check it and try again.`,
        InvalidFlagValue: () =>
          t`Something you entered isn't valid. Check it and try again.`,
        NotAuthenticated: () => t`Please log in again.`,
        HeaderTooLarge: () => t`This request is too large. Try again.`,
        OperationFailed: () => t`That didn't work. Try again in a moment.`,
        IncorrectData: () =>
          t`Something you entered isn't valid. Check it and try again.`,
        LiveKitUnavailable: () =>
          t`Voice isn't available right now. Try again later.`,
        NotAVoiceChannel: () => t`This isn't a voice channel.`,
        AlreadyConnected: () => t`You're already in this call.`,
        NotConnected: () => t`You're not in this call.`,
        UnknownNode: () => t`Voice isn't available right now. Try again later.`,
        // where the service is known, useLinkedServiceError names it in
        // these three
        LinkedAccountTaken: () =>
          t`This account is already linked to another Zrzur account.`,
        LinkedSignInFailed: () =>
          t`The service could not confirm the sign-in. Start again from Settings.`,
        LinkedServiceFailed: () =>
          t`The service did not answer. Try again in a few minutes.`,
        LinkedRefreshTooSoon: () =>
          t`You refreshed a moment ago. ${plural(
            Math.max(1, Math.ceil((fields.retry_after ?? 60) / 60)),
            {
              one: "Try again in # minute.",
              other: "Try again in # minutes.",
            },
          )}`,
        ProxyError: () => t`This link couldn't be loaded.`,
        FileTooSmall: () => t`This file is empty.`,
        FileTooLarge: () => t`This file is too large.`,
        NoEmbedData: () => t`This link has no preview.`,
        VosoUnavailable: () =>
          t`Voice isn't available right now. Try again later.`,
        RenderFail: () => t`This page couldn't be shown. Try again.`,
        MissingHeaders: () => t`Something went wrong. Try again in a moment.`,
        BlockedByShield: () => t`This sign up is marked as spam.`,
        EmailFailed: () =>
          t`The email couldn't be sent. Try again in a few minutes.`,
        InvalidToken: () =>
          t`This link has expired or was already used. Ask for a new one.`,
        MissingInvite: () => t`You need an invite to sign up.`,
        InvalidInvite: () => t`This invite has expired or doesn't exist.`,
        Blacklisted: () => t`This email address can't be used.`,
        DisallowedMFAMethod: () =>
          t`This way of confirming isn't allowed here. Choose another one.`,
      };
      const known = plain[err.type as string];
      if (known) {
        // the server didn't send the limit: never print "up to 0"
        if (!max && LIMIT_TYPES.has(err.type as string))
          return t`You've reached the limit for this. Remove one and try again.`;
        return known();
      }

      // voice clips and recorded rooms: not in the SDK's error list until
      // the voice-beta2 contract change is generated
      {
        const voice = err as unknown as { type: string; max?: number };
        if (voice.type === "TooManyVoiceClips")
          return t`You shared all ${voice.max ?? 0} clips of this month. Feather gives you more.`;
        if (voice.type === "RecordingTimeUsedUp")
          return voice.max
            ? t`This server used its recording time for this month.`
            : t`Recording needs Wings on this server.`;
        if (voice.type === "VoiceNotAgreed")
          return t`Someone in it did not agree to be recorded. Nothing was saved.`;
      }

      // teams (proposal 0008): not in the SDK's error list yet
      {
        const team = err as unknown as {
          type: string;
          max?: number;
          reason?: string;
          field?: string;
          role?: string;
        };
        switch (team.type) {
          case "PlusRequired":
            return t`This needs the captain's Feather.`;
          // a server's or a team's Wings level (proposal 0007, 0008)
          case "LevelRequired": {
            const { level, feature } = err as unknown as {
              level?: number;
              feature?: string;
            };
            // a team: 2 Wings unlock every team feature at once
            if (feature?.startsWith("team")) {
              const wings = teamLevelWings(level ?? 1);
              return t`Give the team ${wings} Wings to unlock every team feature.`;
            }
            return typeof level === "number"
              ? t`This needs Wings level ${level}.`
              : t`This needs a higher Wings level.`;
          }
          case "TeamLogoTooLarge":
            return typeof team.max === "number"
              ? t`This picture is too large. A team logo can be at most ${sizeText(team.max, i18n().locale)}.`
              : t`This picture is too large for a team logo.`;
          case "TeamsDisabled":
            return t`Teams are off at the moment.`;
          case "LeaguesDisabled":
            return t`Leagues are off at the moment.`;
          case "TeamNameTaken":
            return t`Another team already has this name or tag.`;
          case "TooManyTeams":
            return team.max
              ? t`You can be in up to ${team.max} teams.`
              : t`You're in as many teams as you can be.`;
          case "TeamFull":
            return team.max
              ? t`This team is full: it has ${team.max} members.`
              : t`This team is full.`;
          case "TeamRoleRequired":
            return team.role === "Captain"
              ? t`Only the captain can do this.`
              : t`Only the captain or a co-captain can do this.`;
          case "TeamInvalid":
            switch (team.reason) {
              case "filtered":
              case "reserved":
                return t`This name or tag can't be used. Choose another one.`;
              case "characters":
                return t`This has characters a team can't use.`;
              case "too_many":
              case "count":
                return t`There are too many of these.`;
              case "length":
                return t`This is too long or too short.`;
              default:
                return t`Something you entered isn't valid. Check it and try again.`;
            }
          case "TeamConflict":
            switch (team.reason) {
              case "already_member":
                return t`You're already in this team.`;
              case "not_member":
                return t`This person isn't in the team.`;
              case "pending":
                return t`There's already a request waiting.`;
              case "refused_recently":
                return t`This team said no recently. Try again later.`;
              case "expired":
                return t`This request has expired.`;
              case "not_pending":
                return t`This request was already answered.`;
              case "captain_must_hand_over":
                return t`Make someone else captain before you leave.`;
              case "not_recruiting":
                return t`This team isn't looking for players right now.`;
              case "confirm_name":
                return t`Type the team's name to confirm.`;
              case "team_chat":
                return t`The team chat couldn't be changed.`;
              case "server_has_team":
                return t`This server already has a team.`;
              case "team_server_fixed":
                return t`A team stays with its server.`;
              case "captain_is_server_owner":
                return t`Only the server's owner can be the team's captain.`;
              case "home_required":
                return t`This team's home server is gone. Pick a new home server first.`;
              default:
                return t`This can't be done right now.`;
            }
        }
      }

      // server levels (proposal 0007) and tournaments (proposal 0006): not
      // in the SDK's error list yet
      {
        const extra = err as unknown as {
          type: string;
          level?: number;
          max?: number;
          reason?: string;
          field?: string;
          instance?: boolean;
        };
        if (extra.type === "LevelRequired") {
          const level = extra.level ?? 3;
          return t`This needs a server at level ${level}. Supercharge the server with Wings to unlock it.`;
        }
        if (extra.type === "CommentaryRoomFull")
          // Zrzur's own capacity, not the server's level: no level helps
          return extra.instance === true
            ? t`Zrzur's live rooms are full right now. Try again later.`
            : t`The commentary room is full. Try again in a moment.`;
        if (extra.type === "TournamentsDisabled")
          return t`Tournaments are turned off in this server.`;
        if (extra.type === "TooManyTournaments")
          return extra.max
            ? t`This server already has ${plural(extra.max, { one: "# tournament", other: "# tournaments" })} that are not over. Finish or cancel one first.`
            : t`This server has as many tournaments as it can run at once. Finish or cancel one first.`;
        if (extra.type === "TournamentIneligible")
          switch (extra.reason) {
            case "members_only":
              return t`Only members of this server can take part.`;
            case "account_age":
              return t`Your account is too new to take part in this tournament.`;
            case "bot":
              return t`Bots can't take part in tournaments.`;
            case "closed":
              return t`Registration is closed.`;
            default:
              return t`You can't take part in this tournament.`;
          }
        if (extra.type === "TournamentConflict")
          switch (extra.reason) {
            case "already_registered":
              return t`You're already in this tournament.`;
            case "not_registered":
              return t`You're not in this tournament.`;
            case "team_full":
              return t`The team is full.`;
            case "team_incomplete":
              return t`The team doesn't have all its players yet.`;
            case "not_invited":
              return t`This invitation is no longer open.`;
            case "not_enough_participants":
              return t`There aren't enough participants to start.`;
            case "matches_open":
              return t`Some matches are not decided yet.`;
            case "not_captain":
              return t`Only the team's captain can do this.`;
            case "not_your_turn":
              return t`It's the other side's turn in the veto.`;
            case "veto_over":
              return t`The veto is already over.`;
            case "no_veto":
              return t`This tournament has no map veto.`;
            case "busy":
              return t`Someone else changed this tournament just now. Try again.`;
            case "match_in_play":
              return t`Swap players between matches, not while one is being played.`;
            case "no_room":
              return t`The commentary room isn't there any more, so the broadcast can't be reopened.`;
            case "commentary_off":
              return t`The commentary room is turned off for this tournament.`;
            case "daily_limit":
              return t`The broadcast time for today is used up; it opens again tomorrow. Level 3 has no limit.`;
            case "instance_busy":
              return t`Zrzur is busy right now. Try again later.`;
            case "decided":
              return t`This match already has a result.`;
            case "already_voted":
              return t`You already voted. A vote can't be changed.`;
            case "has_entries":
              return t`The team size can't change once people have registered.`;
            case "captain":
              return t`The captain can't leave the team. Withdraw the entry instead.`;
            case "no_checkin":
              return t`This tournament has no check-in.`;
            case "full":
              return t`The waitlist is full.`;
            case "own_match":
              return t`You play in this match, so another referee or organiser has to decide it.`;
            case "too_many_invites":
              return t`The team has as many open invitations as it can have. Withdraw one first.`;
            default:
              return t`This can't be done at this stage of the tournament.`;
          }
        if (extra.type === "TournamentInvalid")
          switch (`${extra.field}:${extra.reason}`) {
            case "accept_rules:required":
              return t`Accept the rules to register.`;
            case "answers:required":
              return t`Answer the required questions to register.`;
            case "answers:too_long":
              return t`An answer can be 100 characters at most.`;
            case "at:past":
              return t`Pick a time that hasn't passed yet.`;
            case "at:out_of_round":
              return t`Pick a time inside this round's days.`;
            case "user:yourself":
              return t`You can't vote for yourself.`;
            case "user:not_a_player":
            case "out:not_a_player":
              return t`They didn't play in this tournament.`;
            case "user:not_a_member":
              return t`They're not a member of this server.`;
            case "in:not_a_substitute":
              return t`They're not one of the team's substitutes.`;
            case "map:unknown":
              return t`That map is already gone from the veto.`;
            case "starts_at:out_of_range":
              return t`Pick a start time that hasn't passed and isn't too far ahead.`;
            case "registration_closes_at:order":
              return t`Registration has to close after it opens and before the start.`;
            case "team_name:empty":
              return t`Give the team a name.`;
            case "url:not_https":
              return t`Use a link that starts with https://.`;
            case "commentators:out_of_range":
              return t`Choose one or two commentators.`;
            case "commentators:too_many":
              return t`This server's level allows fewer commentators.`;
            case "commentators:not_a_member":
              return t`Commentators have to be members of this server.`;
            case "max_participants:channel_budget":
              return t`The match rooms for this many places wouldn't fit in the server's channel limit. Choose fewer places or turn the match rooms off.`;
            case "winner:not_a_side":
              return t`The winner has to be one of the two sides.`;
            case "score:score":
              return t`The winner needs the higher score, within the series.`;
            case "reason:empty":
              return t`Write a reason.`;
            default:
              return t`Something you entered isn't valid. Check it and try again.`;
          }
      }
      switch (err.type) {
        case "AlreadyFriends":
          return t`Already friends with this user.`;
        case "AlreadyInGroup":
          return t`You're already part of this group.`;
        case "AlreadyInServer":
          return t`You're already part of this server.`;
        case "AlreadyOnboarded":
          return t`Your user has already been created? Try logging in again or refreshing the app.`;
        case "AlreadyPinned":
          return t`This message is already pinned.`;
        case "AlreadySentRequest":
          return t`You've already sent a request to this user.`;
        case "Banned":
          if (context === "discover")
            return t`You may not submit this item to discover.`;
          return t`You are banned from this server.`;
        case "Blocked":
          return t`You have this user blocked.`;
        case "BlockedByOther":
          return t`This user has blocked you.`;
        case "BotIsPrivate":
          return t`This bot is private and can only be added by the creator.`;
        case "CaptchaFailed":
          return t`The security check didn't work. Please try again.`;
        case "CannotEditMessage":
          return t`Cannot edit this message.`;
        case "E2eeConflict":
          return t`Someone changed this encrypted chat at the same moment. Please try again.`;
        case "E2eeRequired":
          return t`This chat is end-to-end encrypted. Unlock encryption on this device to send here.`;
        case "CannotGiveMissingPermissions":
          return t`You cannot give yourself missing permissions.`;
        case "CannotJoinCall":
          return t`You cannot join this call.`;
        case "CannotRemoveYourself":
          return t`You cannot remove yourself.`;
        case "CannotReportYourself":
          return t`You cannot report yourself.`;
        case "CannotTimeoutYourself":
          return t`You cannot timeout yourself.`;
        case "DatabaseError":
          return t`Something went wrong on our side. Try again in a moment.`;
        case "DiscriminatorChangeRatelimited":
          return t`You changed your username twice today. Try again tomorrow.`;
        case "DuplicateNonce":
          return t`This has already been sent.`;
        case "EmptyMessage":
          return t`This message is empty and has not been sent.`;
        case "FailedValidation":
          return (
            ticketReason((err as unknown as { error?: unknown }).error) ??
            validationMessage(
              (err as unknown as { fields?: unknown }).fields,
            ) ??
            t`Something you entered isn't valid. Check it and try again.`
          );
        case "FeatureDisabled":
          if (
            (err as unknown as { feature?: string }).feature ===
            "server_events_server"
          )
            return t`Events are off in this server.`;
          if ((err as unknown as { feature?: string }).feature === "steam")
            return t`Steam can't be linked on this server yet.`;
          return t`This feature is currently disabled.`;
        case "FileTypeNotAllowed":
          return t`This file type is not allowed.`;
        case "GroupTooLarge":
          return t`This group is too large, you can have up to ${err.max} users.`;
        case "ImageProcessingFailed":
          return t`Failed to process the image you provided.`;
        case "InternalError":
          return t`Something went wrong on our side. Try again in a moment.`;
        case "InvalidCredentials":
          return t`Provided email or password is wrong.`;
        case "InvalidSession":
          return t`Please log in again.`;
        case "InvalidUsername":
          return t`This username is not allowed. Use Latin letters (a-z), numbers, underscores (_) or dots (.).`;
        case "MissingPermission":
          if (err.permission === "CreateThreads")
            return t`You can't start threads in this channel.`;
          if (err.permission === "CreateForumPosts")
            return t`You can't start posts in this forum.`;
          if (err.permission === "SendMessageInThreads")
            return t`You can't write in this thread.`;
          if (err.permission === "CreatePolls")
            return t`You can't start polls in this channel.`;
          return t`You do not have permission to do this.`;
        case "MissingUserPermission":
          return t`You do not have permission to do this.`;
        case "NoEffect":
          return t`That action had no effect.`;
        case "NotElevated":
          return t`Your role ranking is too low to take this action.`;
        case "NotFound":
          return t`Could not find what you requested.`;
        case "ReachedMaximumBots":
          return t`You've reached your personal bot limit.`;
        case "UsernameTaken":
          return t`This username is already taken.`;
        case "TooManyEmoji":
          return t`You can't have more than ${err.max} emojis on this server.`;
        case "TooManyStickers":
          return t`This server has ${err.max} stickers already. Remove one first.`;
        case "TooManySounds":
          return t`The soundboard has ${err.max} sounds already. Remove one first.`;
        case "SoundAlreadyAdded":
          return t`This sound is on the soundboard already.`;
        case "TooManyUserNotes":
          return t`You keep ${err.max} notes about people already. Remove one first.`;
        case "GameNotFound":
          return t`This game isn't in the game list.`;
        case "GameCatalogueUnavailable":
          return t`The game list isn't available right now. Try again later.`;
        case "SoundLibraryUnavailable":
          return t`The sound library isn't ready yet. Try again in a minute.`;
        case "TooManySpeakers":
          return t`The stage has ${err.max} speakers already. Send one back to the listeners first.`;
        case "TooManyChannelWebhooks":
          return t`This channel has as many webhooks as it can have (${err.max}). Delete one first.`;
        case "TooManyServerEvents":
          return t`This server already has ${err.max} upcoming events. Cancel or delete one first.`;
        case "TooManyServerEventDrafts":
          return t`This server already has ${err.max} event drafts. Publish or delete one first.`;
        case "ServerEventFull":
          return t`All seats are taken and there is no waiting list.`;
        case "ServerEventOverCapacity":
          return t`All ${err.capacity} seats are taken. Confirm to seat one more person.`;
        case "ServerEventReasonRequired":
          return t`This event is private. Write why you need its list of people; your access is noted in the audit log.`;
        case "ServerEventInvalid":
          return t`This event can't be saved like this. Check the fields and try again.`;
        case "TooManyServerWebhooks":
          return t`This server has as many webhooks as it can have (${err.max}). Delete one first.`;
        case "ThreadsDisabled":
          return t`Threads are off in this server. Existing ones can only be read.`;
        case "ForumsDisabled":
          return t`Forums are off in this server. Existing posts can only be read.`;
        case "PluginsDisabled":
          return t`Plugins aren't available on Zrzur right now.`;
        case "ForumThreadRequired":
          return t`Webhooks in a forum post into a thread, so name one when sending.`;
        case "RateLimited": {
          // sign-in answers how long to wait (retry_after, milliseconds)
          const { retry_after, retryAfter } = err as unknown as {
            retry_after?: unknown;
            retryAfter?: unknown;
          };
          const wait = Number(retry_after ?? retryAfter);
          if (Number.isFinite(wait) && wait >= 10_000) {
            const minutes = Math.max(1, Math.ceil(wait / 60_000));
            return t`Too many attempts. ${plural(minutes, {
              one: "Try again in # minute.",
              other: "Try again in # minutes.",
            })}`;
          }
          if (Number.isFinite(wait) && wait > 0) {
            const seconds = Math.max(1, Math.ceil(wait / 1000));
            return t`That was a lot at once. ${plural(seconds, {
              one: "Try again in # second.",
              other: "Try again in # seconds.",
            })}`;
          }
          return t`Too many messages at once. Wait a moment and try again.`;
        }
        case "TooManyChannels":
          return t`You can't have more than ${err.max} channels on this server.`;
        case "TooManyServers":
          return t`You can't be in more than ${err.max} servers, please leave one and try again.`;
        case "TooManyPendingFriendRequests":
          return t`You've sent too many friend requests, the maximum is ${err.max}`;
        case "PayloadTooLarge":
          return t`Your message is too long, please remove some characters and try again.`;
        case "ShortPassword":
          return t`The password is too short.`;
        case "LockedOut":
          return t`You have been locked out for entering a wrong password multiple times. Please wait a couple minutes and try again.`;
        case "CompromisedPassword":
          return t`This password has previously appeared in security leaks, please use another password.`;
        case "UnverifiedAccount":
          return t`This account is not activated! Please check your account's inbox and try again.`;
        case "TotpAlreadyEnabled":
          return t`Multi-factor authentication is already enabled for this account.`;
        case "ContactSupport":
          switch (err.locale) {
            case "discover.bot_removal_approved":
              return t`The bot is already on discover, the user must contact support to have it removed`;
            case "discover.bot_removal_removed":
              return t`The bot has been removed from discover by moderators, the user must contact support.`;
            case "discover.server_removal_approved":
              return t`The server is already on discover, the user must contact support to have it removed.`;
            case "discover.server_removal_removed":
              return t`The server has been removed from discover by moderators, the user must contact support.`;
            case "discover.declined_apply_again":
              return t`The Discover request was declined. Declined requests cannot be removed, but the user may submit again.`;
            case "discover.cannot_auto_remove":
              return t`The Discover request is approved or the item has been removed from discover. In either case, the user must contact support.`;
            case "discover.removed_cannot_apply":
              return t`The item was removed by moderators, and as such future applications are prohibited. Contact support for more information.`;
            default:
              return t`Your request failed. Please contact support.`;
          }

        default:
          return t`Something went wrong. Try again in a moment.`;
      }
    }

    // a message the caller already translated (see `translatedError`) is
    // shown as written; any other Error's text is technical and English, so
    // it only goes under "Details"
    if (error instanceof Error || isTranslatedMessage(error)) {
      if (isTranslatedMessage(error)) {
        const message = error.message.trim();
        if (message) return message;
      }
      if (isNetworkFailure(error)) {
        return t`Can't reach Zrzur. Check your connection.`;
      }
      return t`Something went wrong. Try again in a moment.`;
    }
    if (
      (error as { message?: never } | undefined)?.message &&
      typeof (error as { message: never }).message === "string"
    ) {
      return t`Something went wrong. Try again in a moment.`;
    } else if (typeof error === "string") {
      // Strip HTML from string. Parse in an inert document: innerHTML on an
      // element of the live page would load <img onerror=...> and run it.
      const p = new DOMParser().parseFromString(error, "text/html");
      p.querySelector("head")?.remove();
      p.querySelector("[role=contentinfo]")?.remove();
      error = (p.body?.textContent ?? "").trim().replace(RE_BREAK, ". ");
    }

    // an object we know nothing about would print as "[object Object]"
    if (error && typeof error === "object") {
      return t`Something went wrong. Try again in a moment.`;
    }

    return t`Something went wrong. Try again in a moment.`;
  };
}

/**
 * The technical part of an error, for the "Details" fold: the error type and
 * a plain line from the server. Not translated. Paths, source locations and
 * text from libraries stay out: they go to the log, not to a person.
 * @param error Anything thrown
 * @returns One or more lines, or undefined if there is nothing to add
 */
/**
 * The title of an error written in plain words with a name of its own
 * (`error.name = t\`File too large\``), if it has one
 */
export function errorTitle(error: unknown): string | undefined {
  if (!isTranslatedMessage(error)) return undefined;
  const name = error.name?.trim();
  return name && name !== "Error" ? name : undefined;
}

export function errorDetails(error: unknown): string | undefined {
  // plain words over a technical cause: the cause is the detail
  if (isTranslatedMessage(error)) {
    // plain words alone: nothing technical to add ("Details" repeated them)
    return error.cause === undefined ? undefined : errorDetails(error.cause);
  }
  const clean = cleanError(error);
  if (typeof clean === "string") {
    const text = new DOMParser()
      .parseFromString(clean, "text/html")
      .body?.textContent?.trim()
      .replace(RE_BREAK, ". ");
    return text && !RAW_VALIDATOR_TEXT.test(text) ? text : undefined;
  }
  if (!clean || typeof clean !== "object") return undefined;

  const { type, error: line } = clean as Record<string, unknown>;
  const lines: string[] = [];
  if (typeof type === "string" && type !== "Unknown") lines.push(type);
  if (typeof line === "string" && !RAW_VALIDATOR_TEXT.test(line))
    lines.push(line);
  if (clean instanceof Error && clean.message && !lines.length) {
    if (!RAW_VALIDATOR_TEXT.test(clean.message)) lines.push(clean.message);
  }
  return lines.join("\n") || undefined;
}

type TranslatedErrorProps = {
  error: unknown;
  /** Show the technical part under "Details" (default: yes) */
  details?: boolean;
};

export function TranslatedError(props: TranslatedErrorProps) {
  const err = useError();

  const errorString = createMemo(() => {
    const clean = cleanError(props.error);

    if (
      (clean as { type?: never } | undefined)?.type &&
      typeof (clean as { type: never }).type === "string"
    ) {
      const err = clean as API.Error;

      return err;
    }

    return err(props.error);
  });

  const details = () => errorDetails(props.error);

  return (
    <>
      <Switch fallback={errorString() as string}>
        <Match when={typeof errorString() !== "string"}>
          <Switch fallback={err(props.error)}>
            <Match
              when={(errorString() as API.Error).type === "BlockedByShield"}
            >
              <Trans>
                This sign up is marked as spam. Please see{" "}
                <a
                  href="/help/blocked-for-spam"
                  target="_blank"
                  rel="noreferrer"
                >
                  this support article.
                </a>
              </Trans>
            </Match>
          </Switch>
        </Match>
      </Switch>
      <Show when={props.details !== false && details()}>
        <details class="z-error-details">
          <summary>
            <Trans>Details</Trans>
          </summary>
          <code>{details()}</code>
        </details>
      </Show>
    </>
  );
}
